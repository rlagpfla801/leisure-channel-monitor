import { channelName } from './channels';
import { crossChannelKey, discountRate } from './matching';
import { dayKey } from './format';
import type { ChannelId, Listing, PricePoint } from './types';

export const active = (ls: Listing[]) => ls.filter((l) => l.status === '판매 중');

export function priceStats(ls: Listing[]) {
  const prices = active(ls).map((l) => l.price);
  if (!prices.length) return { min: null, max: null, avg: null, spread: null, count: 0, stdev: null };
  const min = Math.min(...prices), max = Math.max(...prices);
  const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
  const stdev = Math.sqrt(prices.reduce((a, b) => a + (b - avg) ** 2, 0) / prices.length);
  return { min, max, avg: Math.round(avg), spread: max - min, count: prices.length, stdev: Math.round(stdev) };
}

export interface ChannelSummary { channel: ChannelId; name: string; min: number; avg: number; max: number; count: number; avgDiscount: number | null; }

export function byChannel(ls: Listing[]): ChannelSummary[] {
  const m = new Map<ChannelId, Listing[]>();
  active(ls).forEach((l) => m.set(l.channel, [...(m.get(l.channel) ?? []), l]));
  return [...m.entries()].map(([ch, arr]) => {
    const p = arr.map((a) => a.price);
    const ds = arr.map((a) => discountRate(a.price, a.originalPrice)).filter((x): x is number => x != null);
    return {
      channel: ch, name: channelName(ch), count: arr.length,
      min: Math.min(...p), max: Math.max(...p), avg: Math.round(p.reduce((a, b) => a + b, 0) / p.length),
      avgDiscount: ds.length ? Math.round(ds.reduce((a, b) => a + b, 0) / ds.length) : null,
    };
  }).sort((a, b) => a.min - b.min);
}

/** 옵션(권종·연령·이용일·인원) 기준 그룹별 가격 – 상품명이 아니라 실제 옵션으로 비교 */
export function byOption(ls: Listing[]) {
  const m = new Map<string, Listing[]>();
  active(ls).forEach((l) => m.set(l.optionKey, [...(m.get(l.optionKey) ?? []), l]));
  return [...m.entries()].map(([key, arr]) => {
    const p = arr.map((a) => a.price);
    return { optionKey: key, label: key.split('|').filter((x) => !x.endsWith('미상') && x !== '1인').join(' · ') || '옵션 미상', min: Math.min(...p), max: Math.max(...p), avg: Math.round(p.reduce((a, b) => a + b, 0) / p.length), count: arr.length, channels: new Set(arr.map((a) => a.channel)).size };
  }).sort((a, b) => b.count - a.count);
}

export function byFacility(ls: Listing[]) {
  const m = new Map<string, Listing[]>();
  active(ls).forEach((l) => m.set(l.facility, [...(m.get(l.facility) ?? []), l]));
  return [...m.entries()].map(([facility, arr]) => {
    const s = priceStats(arr);
    const ds = arr.map((a) => discountRate(a.price, a.originalPrice)).filter((x): x is number => x != null);
    return { facility, ...s, channels: new Set(arr.map((a) => a.channel)).size, avgDiscount: ds.length ? Math.round(ds.reduce((a, b) => a + b, 0) / ds.length) : null };
  });
}

/** 동일 판매자·동일 옵션 상품이 2개 이상 채널에 노출된 경우 (재판매/중복 노출) */
export function duplicateGroups(ls: Listing[]) {
  const m = new Map<string, Listing[]>();
  ls.forEach((l) => {
    if (!l.seller) return;
    const k = crossChannelKey(l.facility, l.optionKey, l.seller);
    m.set(k, [...(m.get(k) ?? []), l]);
  });
  return [...m.values()].filter((arr) => new Set(arr.map((a) => a.channel)).size > 1);
}

/** 공급 시작일 이후 처음 발견된 채널 수 */
export function newChannelsSince(ls: Listing[], history: PricePoint[], startedAt: string, supplyChannel: ChannelId) {
  const ids = new Set(ls.map((l) => l.id));
  const firstSeen = new Map<ChannelId, string>();
  history.filter((h) => ids.has(h.listingId)).forEach((h) => {
    const cur = firstSeen.get(h.channel);
    if (!cur || h.collectedAt < cur) firstSeen.set(h.channel, h.collectedAt);
  });
  ls.forEach((l) => { if (!firstSeen.has(l.channel)) firstSeen.set(l.channel, l.collectedAt); });
  return [...firstSeen.entries()].filter(([ch, t]) => ch !== supplyChannel && dayKey(t) >= startedAt).map(([ch]) => ch);
}

/** 채널별 일자 최저가 시계열 (차트용) */
export function dailySeries(history: PricePoint[], listingIds?: Set<string>) {
  const rows = new Map<string, Record<string, number | string>>();
  const chans = new Set<ChannelId>();
  history.filter((h) => !listingIds || listingIds.has(h.listingId)).forEach((h) => {
    const d = dayKey(h.collectedAt);
    const row = rows.get(d) ?? { date: d };
    const cur = row[h.channel] as number | undefined;
    if (cur == null || h.price < cur) row[h.channel] = h.price;
    rows.set(d, row);
    chans.add(h.channel);
  });
  return { data: [...rows.values()].sort((a, b) => String(a.date).localeCompare(String(b.date))), channels: [...chans] };
}

/** 가격 변동 내역 (직전 수집 대비 인상/인하) */
export function priceChanges(history: PricePoint[]) {
  const byListing = new Map<string, PricePoint[]>();
  history.forEach((h) => byListing.set(h.listingId, [...(byListing.get(h.listingId) ?? []), h]));
  const out: (PricePoint & { prev: number; diff: number })[] = [];
  byListing.forEach((arr) => {
    arr.sort((a, b) => a.collectedAt.localeCompare(b.collectedAt));
    for (let i = 1; i < arr.length; i++) {
      if (arr[i].price !== arr[i - 1].price) out.push({ ...arr[i], prev: arr[i - 1].price, diff: arr[i].price - arr[i - 1].price });
    }
  });
  return out.sort((a, b) => b.collectedAt.localeCompare(a.collectedAt));
}
