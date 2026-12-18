/**
 * 노출 모니터링(Playwright)으로 실제 페이지에서 확인한 상품 → 가격 모니터링 화면용 Listing 변환
 * 가격이 화면에 보인 상품만 사용하며, 모두 '실제 수집 · 확인됨'입니다.
 */
import { dedupKey, optionKey, parseOptions } from '../matching';
import type { ChannelId, Listing, MonitorSettings, PricePoint } from '../types';
import { itemId, readDb } from './store';

const CH: Record<string, ChannelId> = {
  'G마켓': 'gmarket', '옥션': 'auction', '11번가': '11st', '네이버쇼핑': 'naver', '네이버': 'naver', '쿠팡': 'coupang', '티몬': 'tmon', '위메프': 'wemakeprice',
  '카카오톡 쇼핑': 'kakao', '카카오': 'kakao', 'SSG': 'ssg', '롯데ON': 'lotteon', '인터파크(NOL)': 'interpark', '인터파크': 'interpark', '야놀자': 'yanolja', '여기어때': 'yeogi', '클룩': 'klook', 'KKday': 'kkday',
};
const channelId = (name: string): ChannelId => CH[name] ?? 'etc';
const PROMO = /특가|세일|sale|딜|deal|타임|flash|할인|쿠폰|기획전|오늘만|한정|최저가|핫/i;
export const DEAL_DISCOUNT = 20;

/** 특가 판정 근거 (등록 페이지 유형 · 구좌명 · 상품명 표기 · 할인율) */
export function dealReason(e: { pageType: string; section: string; name: string | null; discountRate: number | null }): string | null {
  if (e.pageType === '특가' || e.pageType === '기획전') return `${e.pageType} 페이지`;
  if (PROMO.test(e.section)) return `특가 구좌 '${e.section}'`;
  if (PROMO.test(e.name ?? '')) return '상품명 특가 표기';
  if ((e.discountRate ?? 0) >= DEAL_DISCOUNT) return `할인율 ${e.discountRate}%`;
  return null;
}

export async function exposureListings(settings: MonitorSettings): Promise<{ listings: Listing[]; history: PricePoint[] }> {
  const db = await readDb();
  const facilityOf = (side: 'own' | 'competitor', kw: string) => {
    const pool = side === 'own' ? settings.facilities : settings.competitorFacilities;
    return pool.find((f) => f.includes(kw) || kw.includes(f)) ?? (side === 'own' ? settings.facilities[0] ?? kw : kw);
  };
  const listings: Listing[] = [];
  for (const e of db.exposures) {
    if (e.price == null) continue;
    const options = parseOptions(e.name ?? '');
    const ok = optionKey(options);
    const facility = facilityOf(e.side, e.keyword);
    const channel = channelId(e.channel);
    listings.push({
      id: `X-${e.key}`,
      facility, channel,
      title: e.name ?? '(상품명 확인 불가)',
      price: e.price,
      originalPrice: e.discountRate && e.discountRate > 0 && e.discountRate < 100 ? Math.round(e.price / (1 - e.discountRate / 100) / 100) * 100 : null,
      options, optionKey: ok,
      usagePeriod: options.season ?? null, conditions: options.dayType ?? null,
      imageUrl: null,
      url: e.url ?? db.targets.find((t) => t.id === e.targetId)?.url ?? '',
      seller: e.brand,
      collectedAt: e.lastSeen,
      status: e.active ? '판매 중' : '확인 불가',
      matchType: '확인됨', matchScore: 90, origin: 'live',
      externalId: e.key,
      dedupKey: dedupKey(facility, channel, ok, e.brand, e.price),
      verification: 'page',
      exposure: (() => { const r = dealReason(e); return { page: e.label, pageType: e.pageType, section: e.section, positionInSection: e.positionInSection, isAd: e.isAd, isDeal: !!r, dealReason: r }; })(),
    });
  }
  const history: PricePoint[] = [];
  for (const run of db.runs) for (const p of run.pages) for (const it of p.items) {
    if (it.price == null) continue;
    const key = `${p.targetId}|${itemId(it)}`;
    const l = listings.find((x) => x.id === `X-${key}`);
    if (!l) continue;
    history.push({ listingId: l.id, facility: l.facility, channel: l.channel, optionKey: l.optionKey, price: it.price, collectedAt: p.finishedAt, origin: 'live' });
  }
  history.sort((a, b) => a.collectedAt.localeCompare(b.collectedAt));
  return { listings, history };
}
