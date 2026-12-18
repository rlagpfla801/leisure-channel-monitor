/**
 * NAVER API HUB – 검색 API (웹문서·블로그·카페글)
 * https://api.ncloud-docs.com/docs/naver-api-hub-overview
 *
 * 2026-07-31 네이버 쇼핑 검색 API(shop.json)가 종료되었고 공식 대체 API가 없습니다.
 * 대신 API HUB로 이전된 웹문서·블로그·카페글 검색으로
 *  - G마켓·옥션·11번가·쿠팡·스마트스토어 등의 판매 페이지 링크가 노출된 경우 (링크 도메인으로 채널 식별)
 *  - 블로그·카페에서 "OO에서 25,000원" 식으로 재판매가 언급된 경우
 * 를 찾아냅니다. 가격은 검색 요약문에서 추출한 값이라 모든 결과는 '추정'으로 분류됩니다.
 * 호출 한도: 검색 API 일 25,000회 (HUB 콘솔에서 확인)
 */
import { CHANNELS, resolveChannelFromUrl } from '../channels';
import type { ChannelId } from '../types';
import type { Collector, RawItem } from './types';

const BASE = 'https://naverapihub.apigw.ntruss.com/search/v1';
const ENDPOINTS = [
  { path: 'webkr', label: '웹문서' },
  { path: 'blog', label: '블로그' },
  { path: 'cafearticle', label: '카페' },
] as const;

interface HubItem {
  title: string; link: string; description: string;
  bloggername?: string; cafename?: string;
}

const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** 요약문에서 가격(원) 추출: 1,000원 ~ 1,000,000원 범위만 */
export function extractPrices(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(\d{1,3}(?:,\d{3})+|\d{4,7})\s*원/g)) {
    const n = Number(m[1].replace(/,/g, ''));
    if (n >= 1000 && n <= 1_000_000) out.push(n);
  }
  return out;
}

/** 본문에 채널명이 언급되면 그 채널, 아니면 기타 */
function channelFromText(text: string): ChannelId {
  const t = text.toLowerCase();
  for (const c of CHANNELS) {
    if (c.id === 'etc') continue;
    if (c.aliases.some((a) => a.length >= 2 && t.includes(a.toLowerCase()))) return c.id;
  }
  return 'etc';
}

export const naverCollector: Collector = {
  name: '네이버 API HUB 검색',
  method: 'naver_api',
  channels: ['naver', 'gmarket', 'auction', '11st', 'coupang', 'ssg', 'lotteon', 'interpark', 'tmon', 'wemakeprice', 'etc'],
  isReady: () => Boolean(process.env.NAVER_API_HUB_CLIENT_ID?.trim() && process.env.NAVER_API_HUB_CLIENT_SECRET?.trim()),
  readinessMessage() {
    return this.isReady() ? '연결됨' : 'NAVER_API_HUB_CLIENT_ID / NAVER_API_HUB_CLIENT_SECRET 미설정';
  },
  async search(query: string): Promise<RawItem[]> {
    const out: RawItem[] = [];
    for (const ep of ENDPOINTS) {
      for (const start of [1, 101]) {
        const url = `${BASE}/${ep.path}?query=${encodeURIComponent(query)}&display=100&start=${start}`;
        const res = await fetch(url, {
          headers: {
            'X-NCP-APIGW-API-KEY-ID': process.env.NAVER_API_HUB_CLIENT_ID!.trim(),
            'X-NCP-APIGW-API-KEY': process.env.NAVER_API_HUB_CLIENT_SECRET!.trim(),
          },
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`네이버 API HUB(${ep.label}) 오류 ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const json = (await res.json()) as { total: number; items: HubItem[] };
        for (const it of json.items ?? []) {
          const title = strip(it.title);
          const desc = strip(it.description ?? '');
          const prices = extractPrices(`${title} ${desc}`);
          if (!prices.length) continue; // 가격 언급이 없으면 모니터링 대상 아님
          const price = Math.min(...prices);
          const max = Math.max(...prices);
          const byUrl = resolveChannelFromUrl(it.link);
          out.push({
            channel: byUrl ?? channelFromText(`${title} ${desc}`),
            title,
            price,
            originalPrice: max > price ? max : null,
            imageUrl: null,
            url: it.link,
            seller: it.bloggername || it.cafename || (byUrl ? null : ep.label),
            externalId: `${ep.path}:${it.link}`,
            forceEstimated: true,
          });
        }
        if ((json.items?.length ?? 0) < 100 || start + 100 > json.total) break;
      }
    }
    return out;
  },
};
