import { CHANNELS } from '../channels';
import { dedupKey, optionKey, parseOptions, scoreMatch, normalizeText } from '../matching';
import type { ChannelId, CollectorStatus, Listing, ProductOptions } from '../types';
import { coupangCollector } from './coupang';
import { elevenstCollector } from './elevenst';
import { naverCollector } from './naver';
import { kkdayCollector, klookCollector } from './partners';
import type { Collector, RawItem } from './types';

export const COLLECTORS: Collector[] = [naverCollector, elevenstCollector, coupangCollector, klookCollector, kkdayCollector];

/** 채널별 수집 가능 상태 (설정 화면·검색 결과 상단에 표시) */
export function collectorStatuses(): CollectorStatus[] {
  return CHANNELS.map((c) => {
    if (c.method === 'unavailable') {
      return { channel: c.id, method: c.method, ready: false, state: 'unavailable', message: `공개 API가 없어 자동 수집 불가 (${c.note ?? '허용된 수집 경로 없음'})` };
    }
    const direct = COLLECTORS.find((col) => col.channels.includes(c.id) && col.method !== 'naver_api' && col.isReady());
    if (direct) return { channel: c.id, method: direct.method, ready: true, state: 'ready', message: `${direct.name} 연결됨` };
    if (naverCollector.channels.includes(c.id) && naverCollector.isReady()) {
      return { channel: c.id, method: 'naver_api', ready: true, state: 'ready', message: '네이버 API HUB 웹·블로그·카페 검색으로 판매 링크·재판매 언급 탐지 (가격은 요약문 기준, 추정)' };
    }
    const viaNaver = naverCollector.channels.includes(c.id);
    const own = COLLECTORS.find((col) => col.channels.includes(c.id) && col.method !== 'naver_api');
    const how = viaNaver ? '네이버 API HUB 키(NAVER_API_HUB_CLIENT_ID/SECRET)를 넣으면 웹·블로그·카페 언급 탐지 시작 (쇼핑 검색 API는 2026-07-31 종료)' : own?.readinessMessage() ?? '';
    return { channel: c.id, method: c.method, ready: false, state: 'pending', message: `API 키 연결 필요 – ${how}` };
  });
}

export const anyCollectorReady = () => COLLECTORS.some((c) => c.isReady());

export interface SearchInput {
  facility: string;
  keyword: string;
  reference?: ProductOptions;
  channels?: ChannelId[];
}

export interface SearchOutput {
  listings: Listing[];
  errors: { collector: string; message: string }[];
  statuses: CollectorStatus[];
}

const isDirectProductUrl = (url: string) => !/search|query=|keyword=|kwd=/.test(url);

/** 실제 수집 실행: 준비된 수집기를 병렬 호출 → 시설 매칭 → 옵션 파싱 → 중복 제거 */
export async function runSearch(input: SearchInput): Promise<SearchOutput> {
  const errors: SearchOutput['errors'] = [];
  const ready = COLLECTORS.filter((c) => c.isReady());
  const raws: RawItem[] = [];
  await Promise.all(
    ready.map(async (c) => {
      try {
        raws.push(...(await c.search(input.keyword)));
      } catch (e) {
        errors.push({ collector: c.name, message: (e as Error).message });
      }
    }),
  );

  const now = new Date().toISOString();
  const seen = new Set<string>();
  const listings: Listing[] = [];
  for (const r of raws) {
    if (input.channels?.length && !input.channels.includes(r.channel)) continue;
    if (!r.price || !r.url) continue;
    const match = scoreMatch(r.title, input.facility, input.keyword, input.reference);
    if (!match) continue; // 시설명이 없는 상품은 제외
    const title = r.title.replace(/<[^>]+>/g, '');
    const options = parseOptions(title);
    const ok = optionKey(options);
    const dk = dedupKey(input.facility, r.channel, ok, r.seller, r.price);
    // 같은 채널·판매자·옵션·가격이면 중복 → 1건만 유지 (외부 ID가 있으면 외부 ID 기준)
    const uniq = r.externalId ? `${r.channel}#${r.externalId}` : dk;
    if (seen.has(uniq)) continue;
    seen.add(uniq);
    const original = r.originalPrice && r.originalPrice > r.price ? r.originalPrice : null;
    listings.push({
      id: `L-${r.channel}-${r.externalId ?? normalizeText(title).slice(0, 24)}-${r.price}`,
      facility: input.facility,
      channel: r.channel,
      title,
      price: r.price,
      originalPrice: original,
      options,
      optionKey: ok,
      usagePeriod: options.season ?? null,
      conditions: options.dayType ?? null,
      imageUrl: r.imageUrl ?? null,
      url: r.url,
      seller: r.seller ?? null,
      collectedAt: now,
      status: '판매 중',
      // 상세페이지 직링크가 아니면 확인됨이라도 추정으로 낮춤
      matchType: !r.forceEstimated && isDirectProductUrl(r.url) ? match.type : '추정',
      matchScore: match.score,
      origin: 'live',
      externalId: r.externalId ?? null,
      dedupKey: dk,
    });
  }
  return { listings, errors, statuses: collectorStatuses() };
}
