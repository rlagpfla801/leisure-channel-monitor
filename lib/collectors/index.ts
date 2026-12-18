import { CHANNELS } from '../channels';
import { dedupKey, facilityAliases as facilityAliasesOf, optionKey, parseOptions, scoreMatch, normalizeText } from '../matching';
import type { ChannelId, CollectorStatus, Listing, ProductOptions } from '../types';
import { coupangCollector } from './coupang';
import { elevenstCollector } from './elevenst';
import { naverCollector } from './naver';
import { kkdayCollector, klookCollector } from './partners';
import type { Collector, RawItem } from './types';
import { MAX_PAGES, pool, verifyProductPage } from './verify';
import { loadLocalKeys } from '../local';

loadLocalKeys(); // PC 실행 시 화면에서 저장한 API 키 불러오기

export const COLLECTORS: Collector[] = [naverCollector, elevenstCollector, coupangCollector, klookCollector, kkdayCollector];

/** 채널별 수집 가능 상태 (설정 화면·검색 결과 상단에 표시) */
export function collectorStatuses(): CollectorStatus[] {
  loadLocalKeys();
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

export const anyCollectorReady = () => { loadLocalKeys(); return COLLECTORS.some((c) => c.isReady()); };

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
  const fac = normalizeText(input.facility);
  const extraTokens = normalizeText(input.keyword).split(' ').filter((w) => w.length > 1 && w !== fac && !facilityAliasesOf(input.facility).includes(w));

  // 1) 1차 필터: 채널·가격·관련도
  type Cand = { r: RawItem; verification: NonNullable<Listing['verification']>; soldOut?: boolean };
  const cands: Cand[] = [];
  for (const r of raws) {
    if (input.channels?.length && !input.channels.includes(r.channel)) continue;
    if (!r.url) continue;
    if (r.snippet != null) {
      // 웹·블로그·카페 결과: 제목+요약문에 시설명과 키워드 절반 이상이 있어야 함
      const text = normalizeText(`${r.title} ${r.snippet}`);
      if (!facilityAliasesOf(input.facility).some((a) => text.includes(a))) continue;
      const hit = extraTokens.filter((w) => text.includes(w)).length;
      if (extraTokens.length && hit < Math.ceil(extraTokens.length / 2)) continue;
    }
    cands.push({ r: { ...r }, verification: r.snippet != null ? 'snippet' : 'api' });
  }

  // 2) 판매 페이지 링크는 공개 페이지를 1회 열어 실제 상품명·가격·이미지 확인 (robots.txt 허용 시)
  const toVerify = cands.filter((c) => c.r.verifiable).slice(0, MAX_PAGES);
  await pool(toVerify, 6, async (c) => {
    const v = await verifyProductPage(c.r.url);
    c.verification = v.result;
    if (v.result === 'page' && v.info) {
      c.r.title = v.info.title || c.r.title;
      c.r.price = v.info.price!;
      c.r.originalPrice = v.info.originalPrice ?? (c.r.originalPrice && c.r.originalPrice > v.info.price! ? c.r.originalPrice : null);
      c.r.imageUrl = v.info.image ?? c.r.imageUrl;
      c.r.forceEstimated = false;
      c.soldOut = v.info.soldOut;
    }
  });

  // 3) 매칭·옵션 파싱·중복 제거
  const seen = new Set<string>();
  const listings: Listing[] = [];
  for (const { r, verification, soldOut } of cands) {
    if (!r.price) continue; // 요약문에도 페이지에도 가격이 없으면 제외
    const matchText = verification === 'page' || verification === 'api' ? r.title : `${r.title} ${r.snippet ?? ''}`;
    const match = scoreMatch(matchText, input.facility, input.keyword, input.reference);
    if (!match) continue; // 시설명이 없는 상품은 제외
    const title = r.title.replace(/<[^>]+>/g, '');
    const options = parseOptions(verification === 'page' || verification === 'api' ? title : `${title} ${r.snippet ?? ''}`);
    const ok = optionKey(options);
    const dk = dedupKey(input.facility, r.channel, ok, r.seller, r.price);
    const uniq = r.externalId ? `${r.channel}#${r.externalId}` : dk;
    if (seen.has(uniq)) continue;
    seen.add(uniq);
    const original = r.originalPrice && r.originalPrice > r.price ? r.originalPrice : null;
    const confirmed = (verification === 'page' || (verification === 'api' && !r.forceEstimated)) && isDirectProductUrl(r.url);
    listings.push({
      id: `L-${r.channel}-${r.externalId ?? normalizeText(title).slice(0, 24)}-${r.price}`.slice(0, 200),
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
      status: soldOut ? '판매 종료' : '판매 중',
      // 판매 페이지(또는 공식 API)에서 가격을 확인한 상세페이지만 '확인됨' 가능
      matchType: confirmed ? match.type : '추정',
      matchScore: match.score,
      origin: 'live',
      externalId: r.externalId ?? null,
      dedupKey: dk,
      verification,
    });
  }
  return { listings, errors, statuses: collectorStatuses() };
}
