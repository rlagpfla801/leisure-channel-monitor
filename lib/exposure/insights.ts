/**
 * 규칙 기반 영업 인사이트 (외부 AI API 없음)
 * 모든 문장은 실제 수집 데이터에서 계산합니다.
 *  - kind '사실': 수집 결과 그대로 (개수·순서·가격)
 *  - kind '제안': 사실을 근거로 한 영업 제안 (해석이므로 별도 표시)
 */
import type { ExposureDb, Exposure } from './types';

export interface ExposureInsight {
  level: 'P1' | 'P2' | 'P3';
  kind: '사실' | '제안';
  title: string;
  detail: string;
}

const PROMO = /특가|세일|sale|딜|deal|타임|flash|할인|쿠폰|기획전|오늘만|한정/i;

export function sectionMatrix(active: Exposure[]) {
  const map = new Map<string, { channel: string; label: string; section: string; own: number; competitor: number; compKeywords: Set<string> }>();
  for (const e of active) {
    const k = `${e.targetId}|${e.section}`;
    if (!map.has(k)) map.set(k, { channel: e.channel, label: e.label, section: e.section, own: 0, competitor: 0, compKeywords: new Set() });
    const m = map.get(k)!;
    m[e.side]++;
    if (e.side === 'competitor') m.compKeywords.add(e.keyword);
  }
  return [...map.values()];
}

export function buildInsights(db: ExposureDb): ExposureInsight[] {
  const out: ExposureInsight[] = [];
  const last = db.runs[0];
  if (!last) return [{ level: 'P3', kind: '사실', title: '아직 수집 이력이 없습니다', detail: '모니터링 URL을 확인한 뒤 [데이터 수집]을 눌러 주세요.' }];
  const active = db.exposures.filter((e) => e.active);
  const own = active.filter((e) => e.side === 'own');
  const comp = active.filter((e) => e.side === 'competitor');

  // 1) 경쟁사만 노출된 구좌
  const gaps = sectionMatrix(active).filter((m) => m.competitor > 0 && m.own === 0);
  for (const g of gaps.slice(0, 4)) {
    out.push({ level: 'P1', kind: '사실', title: `경쟁사만 노출된 구좌: ${g.label} › ${g.section}`, detail: `${[...g.compKeywords].join(', ')} 상품 ${g.competitor}개가 노출 중이며 자사 상품은 확인되지 않았습니다.` });
  }
  if (gaps.length) {
    out.push({ level: 'P2', kind: '제안', title: '신규 노출 확보가 필요한 구좌', detail: `${gaps.slice(0, 3).map((g) => `${g.channel} ${g.section}`).join(', ')} 구좌에 경쟁사가 먼저 들어와 있습니다. 해당 채널 MD와 동일 구좌 편성(특가·기획전 참여)을 협의해 보세요.` });
  }

  // 2) 채널별 자사 노출 비중
  const byChannel = new Map<string, { own: number; comp: number }>();
  for (const e of active) { const c = byChannel.get(e.channel) ?? { own: 0, comp: 0 }; e.side === 'own' ? c.own++ : c.comp++; byChannel.set(e.channel, c); }
  for (const [ch, c] of byChannel) {
    const share = Math.round((c.own / Math.max(1, c.own + c.comp)) * 100);
    out.push({ level: share < 30 ? 'P1' : share < 50 ? 'P2' : 'P3', kind: '사실', title: `${ch} 자사 노출 비중 ${share}%`, detail: `자사 ${c.own}개 · 경쟁사 ${c.comp}개 (키워드 일치 상품 기준, 비로그인 화면)` });
  }

  // 3) 직전 수집 대비 변화
  const newComp = comp.filter((e) => e.newInLastRun);
  const newOwn = own.filter((e) => e.newInLastRun);
  const ended = db.exposures.filter((e) => !e.active && e.endedAt && e.endedAt >= last.startedAt);
  if (newOwn.length || newComp.length || ended.length) {
    out.push({ level: 'P2', kind: '사실', title: '직전 수집 대비 노출 변화', detail: `신규 노출: 자사 ${newOwn.length}개 · 경쟁사 ${newComp.length}개 / 노출 종료: 자사 ${ended.filter((e) => e.side === 'own').length}개 · 경쟁사 ${ended.filter((e) => e.side === 'competitor').length}개` });
  }

  // 4) 경쟁사 신규 프로모션
  const promos = newComp.filter((e) => PROMO.test(e.section) || PROMO.test(e.name ?? '') || (e.discountRate ?? 0) >= 30);
  for (const p of promos.slice(0, 3)) {
    out.push({ level: 'P1', kind: '사실', title: `경쟁사 신규 프로모션: ${p.keyword}`, detail: `${p.label} › ${p.section} ${p.positionInSection}번째 · ${p.name ?? ''}${p.price ? ` · ${p.price.toLocaleString('ko-KR')}원` : ''}${p.discountRate != null ? ` (${p.discountRate}%)` : ''}` });
  }
  if (promos.length) out.push({ level: 'P2', kind: '제안', title: '프로모션 대응 검토', detail: `경쟁사가 ${[...new Set(promos.map((p) => p.channel))].join(', ')}에서 할인·특가 구좌에 새로 노출되었습니다. 같은 기간 자사 특가 운영 여부와 가격 경쟁력을 점검하세요.` });

  // 5) 자사 순서 변동
  const moved = own.filter((e) => e.prevPositionOnPage != null && e.prevPositionOnPage !== e.positionOnPage);
  for (const m of moved.slice(0, 3)) {
    const up = m.positionOnPage < (m.prevPositionOnPage ?? 0);
    out.push({ level: up ? 'P3' : 'P2', kind: '사실', title: `자사 노출 순서 ${up ? '상승' : '하락'}: ${m.keyword}`, detail: `${m.label} 페이지 내 ${m.prevPositionOnPage}번째 → ${m.positionOnPage}번째 · ${m.name ?? ''}` });
  }

  // 6) 파트너 협의 자료
  if (own.length || comp.length) {
    const ownSecs = [...new Set(own.map((e) => `${e.channel} ${e.section}`))];
    out.push({ level: 'P3', kind: '제안', title: '파트너사 협의 포인트', detail: `현재 자사 노출 구좌 ${ownSecs.length}곳(${ownSecs.slice(0, 3).join(', ') || '없음'}), 경쟁사 우위 구좌 ${gaps.length}곳입니다. 협의 시 '경쟁사 대비 노출 공백 구좌'와 '자사 특가 제안가'를 함께 제시하면 설득력이 높습니다.` });
  }

  // 7) 수집 실패
  const fails = last.pages.filter((p) => p.status === 'blocked' || p.status === 'failed');
  if (fails.length) out.push({ level: 'P1', kind: '사실', title: `수집 실패 ${fails.length}건 (판단 보류)`, detail: fails.map((f) => `${f.label}: ${f.reason}`).join(' / ') });

  const rank = { P1: 0, P2: 1, P3: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
