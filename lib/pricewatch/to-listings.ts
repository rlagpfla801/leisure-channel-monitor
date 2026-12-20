/**
 * 등록 링크에서 확인한 판매가 → 가격 모니터링 화면용 Listing
 * 각 링크의 '가장 최근 성공 결과'만 현재가로 쓰고, 지난 수집은 가격 변동 이력으로 씁니다.
 */
import { createHash } from 'node:crypto';
import { resolveChannelFromUrl } from '../channels';
import { dedupKey, optionKey, parseOptions } from '../matching';
import type { ChannelId, Listing, PricePoint } from '../types';
import { dealReason } from '../exposure/to-listings';
import { readPw } from './store';
import type { PriceItem, PriceResult } from './types';

const CH: Record<string, ChannelId> = { 야놀자: 'yanolja', 롯데ON: 'lotteon', 롯데온: 'lotteon', 쿠팡: 'coupang', 네이버플레이스: 'naverplace', G마켓: 'gmarket', 지마켓: 'gmarket', 네이버쇼핑: 'naver', '11번가': '11st', 옥션: 'auction', '인터파크(NOL)': 'interpark', 여기어때: 'yeogi' };
const idOf = (r: PriceResult, it: PriceItem) => `P-${r.linkId}-${createHash('md5').update(it.url && r.pageKind === 'list' ? it.url : `${it.name}`).digest('hex').slice(0, 10)}`;

export async function priceLinkListings(): Promise<{ listings: Listing[]; history: PricePoint[] }> {
  const db = await readPw();
  const latest = new Map<string, PriceResult>();
  for (const run of db.runs) for (const r of run.results) if (r.status === 'success' && !latest.has(r.linkId) && db.links.some((l) => l.id === r.linkId)) latest.set(r.linkId, r);
  const listings: Listing[] = [];
  for (const r of latest.values()) {
    const channel = CH[r.channel] ?? resolveChannelFromUrl(r.url) ?? 'etc';
    r.items.forEach((it, i) => {
      const options = parseOptions(it.name ?? '');
      const ok = optionKey(options);
      const reason = dealReason({ pageType: '가격 링크', section: '', name: it.name, discountRate: it.discountRate });
      listings.push({
        id: idOf(r, it), facility: r.facility, channel,
        title: it.name ?? '(상품명 확인 불가)', price: it.price, originalPrice: it.originalPrice,
        options, optionKey: ok, usagePeriod: options.season ?? null, conditions: options.dayType ?? null,
        imageUrl: null, url: it.url ?? r.url, seller: null, collectedAt: r.finishedAt, status: '판매 중',
        matchType: '확인됨', matchScore: 95, origin: 'live', externalId: null,
        dedupKey: dedupKey(r.facility, channel, ok, null, it.price), verification: 'page',
        exposure: { page: r.label || '등록 링크', pageType: '가격 링크', section: it.basis, positionInSection: i + 1, isAd: false, isDeal: !!reason, dealReason: reason },
      });
    });
  }
  const ids = new Set(listings.map((l) => l.id));
  const history: PricePoint[] = [];
  for (const run of db.runs) for (const r of run.results) if (r.status === 'success') for (const it of r.items) {
    const id = idOf(r, it);
    if (!ids.has(id)) continue;
    const l = listings.find((x) => x.id === id)!;
    history.push({ listingId: id, facility: l.facility, channel: l.channel, optionKey: l.optionKey, price: it.price, collectedAt: r.finishedAt, origin: 'live' });
  }
  history.sort((a, b) => a.collectedAt.localeCompare(b.collectedAt));
  return { listings, history };
}
