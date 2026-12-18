/**
 * 자동 인사이트 (규칙 기반).
 * 수집 데이터에서 영업 담당자가 바로 조치할 만한 신호를 우선순위(P1~P3)로 뽑습니다.
 * LLM(Claude 등)을 연결하면 이 결과를 요약·설명하는 용도로 확장할 수 있습니다.
 */
import { byChannel, byOption, duplicateGroups, priceChanges, priceStats } from './analysis';
import { channelName } from './channels';
import { discountRate } from './matching';
import { won } from './format';
import type { ChannelId, Listing, PricePoint, SupplyTarget } from './types';

export interface Insight { level: 'P1' | 'P2' | 'P3'; title: string; detail: string; }

export function ownInsights(rows: Listing[], supplyPrice: number | undefined, supplyChannel: ChannelId, newChannels: ChannelId[]): Insight[] {
  const out: Insight[] = [];
  const live = rows.filter((r) => r.status === '판매 중' && r.matchType === '확인됨');
  if (supplyPrice) {
    const below = live.filter((r) => r.price < supplyPrice).sort((a, b) => a.price - b.price);
    if (below.length) out.push({ level: 'P1', title: `공급가보다 싸게 파는 상품 ${below.length}건`,
      detail: `최저 ${channelName(below[0].channel)} ${won(below[0].price)} (공급가 대비 ${won(supplyPrice - below[0].price)} 낮음)${below[0].seller ? ` · 판매자 ${below[0].seller}` : ''}` });
  }
  const others = new Set(live.map((r) => r.channel).filter((c) => c !== supplyChannel));
  if (others.size) out.push({ level: 'P2', title: `공급처 외 ${others.size}개 채널에 재노출`, detail: [...others].map(channelName).join(', ') });
  if (newChannels.length) out.push({ level: 'P2', title: `공급 이후 새로 노출된 채널 ${newChannels.length}개`, detail: newChannels.map(channelName).join(', ') });
  const dups = duplicateGroups(rows);
  if (dups.length) out.push({ level: 'P3', title: `같은 판매자의 다채널 중복 등록 ${dups.length}건`, detail: dups.slice(0, 3).map((g) => `${g[0].seller}(${[...new Set(g.map((x) => channelName(x.channel)))].join('·')})`).join(', ') });
  const s = priceStats(live);
  if (s.spread && s.min) out.push({ level: 'P3', title: `채널 간 가격 차이 ${won(s.spread)}`, detail: `최저 ${won(s.min)} ~ 최고 ${won(s.max)}, 표준편차 ${won(s.stdev)}` });
  return out;
}

export function competitorInsights(facility: string, rows: Listing[]): Insight[] {
  const out: Insight[] = [];
  const chans = byChannel(rows);
  const opts = byOption(rows);
  if (chans.length) out.push({ level: 'P1', title: `${facility} 최저가는 ${chans[0].name} ${won(chans[0].min)}`, detail: `${chans.length}개 채널 중 최저 · 최고 채널 ${[...chans].sort((a, b) => b.max - a.max)[0].name} ${won(Math.max(...chans.map((c) => c.max)))}` });
  const deep = rows.filter((r) => r.status === '판매 중').map((r) => ({ r, d: discountRate(r.price, r.originalPrice) ?? 0 })).sort((a, b) => b.d - a.d)[0];
  if (deep && deep.d >= 30) out.push({ level: 'P2', title: `최대 할인 ${deep.d}% 특가 진행 중`, detail: `${channelName(deep.r.channel)} · ${deep.r.title.slice(0, 40)}` });
  const main = opts[0];
  if (main) out.push({ level: 'P3', title: `주력 옵션: ${main.label}`, detail: `${main.count}건 / ${main.channels}개 채널 · 평균 ${won(main.avg)}` });
  return out;
}

export function dashboardInsights(listings: Listing[], history: PricePoint[], targets: SupplyTarget[], ownFacilities: string[]): Insight[] {
  const out: Insight[] = [];
  const own = new Set(ownFacilities);
  for (const t of targets.filter((x) => x.active)) {
    const tokens = t.keyword.split(' ').filter((w) => w !== t.facility && w.length > 1);
    const ls = listings.filter((l) => l.facility === t.facility && l.status === '판매 중' && tokens.every((w) => l.title.includes(w)));
    const below = ls.filter((l) => l.price < t.supplyPrice);
    if (below.length) out.push({ level: 'P1', title: `${t.productName}: 공급가 미만 판매 ${below.length}건`, detail: `공급가 ${won(t.supplyPrice)} · 최저 ${won(Math.min(...below.map((l) => l.price)))} (${channelName(below.sort((a, b) => a.price - b.price)[0].channel)})` });
  }
  const changes = priceChanges(history).filter((c) => c.diff < 0);
  const latest = changes[0]?.collectedAt.slice(0, 10);
  const today = changes.filter((c) => c.collectedAt.slice(0, 10) === latest);
  const compDrops = today.filter((c) => !own.has(c.facility));
  if (compDrops.length) {
    const big = [...compDrops].sort((a, b) => a.diff - b.diff)[0];
    out.push({ level: 'P2', title: `경쟁시설 가격 인하 ${compDrops.length}건 (최근 수집)`, detail: `가장 큰 인하: ${big.facility} ${channelName(big.channel)} ${won(-big.diff)} ↓ → ${won(big.price)}` });
  }
  const ownMin = priceStats(listings.filter((l) => own.has(l.facility) && l.optionKey.startsWith('종일권|대인'))).min;
  const comp = listings.filter((l) => !own.has(l.facility) && l.optionKey.startsWith('종일권|대인') && l.status === '판매 중').sort((a, b) => a.price - b.price)[0];
  if (ownMin && comp) out.push({ level: 'P3', title: '종일권·대인 기준 최저가 비교', detail: `우리 ${won(ownMin)} vs 경쟁 최저 ${comp.facility} ${won(comp.price)} (${channelName(comp.channel)})` });
  return out;
}
