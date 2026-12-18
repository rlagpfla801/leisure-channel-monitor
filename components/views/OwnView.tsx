'use client';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, Save, Trash2, Loader2 } from 'lucide-react';
import { byChannel, byOption, dailySeries, duplicateGroups, newChannelsSince, priceStats } from '@/lib/analysis';
import { CHANNELS, channelName } from '@/lib/channels';
import { optionLabel } from '@/lib/matching';
import { won } from '@/lib/format';
import type { AllData } from '@/lib/server-data';
import type { ChannelId, Listing, SupplyTarget } from '@/lib/types';
import type { FacilitySearchResult } from '@/lib/search';
import ListingTable from '../ListingTable';
import { PALETTE_EVENT } from '../CommandPalette';
import SearchStatus from '../SearchStatus';
import InsightPanel from '../InsightPanel';
import { ownInsights } from '@/lib/insights';
import { ChannelPriceChart, HistoryChart } from '../charts';
import { SampleBanner, Stat } from '../ui';

type Form = { facility: string; productName: string; supplyChannel: ChannelId; supplyPrice: string; keyword: string; startedAt: string };
const fromTarget = (t: SupplyTarget): Form => ({ facility: t.facility, productName: t.productName, supplyChannel: t.supplyChannel, supplyPrice: String(t.supplyPrice), keyword: t.keyword, startedAt: t.startedAt });

export default function OwnView({ targets: initialTargets, history, liveReady, listings }: AllData) {
  const params = useSearchParams();
  const [targets, setTargets] = useState(initialTargets);
  const first = initialTargets.find((t) => t.id === params.get('target')) ?? initialTargets[0];
  const [form, setForm] = useState<Form>(first ? fromTarget(first) : { facility: '비발디파크', productName: '', supplyChannel: 'gmarket', supplyPrice: '', keyword: '', startedAt: new Date().toISOString().slice(0, 10) });
  const [result, setResult] = useState<FacilitySearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  async function search(f = form) {
    if (!f.facility || !f.keyword) { setErr('시설명과 상품 키워드를 입력하세요.'); return; }
    setErr(''); setLoading(true);
    try {
      const res = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ facility: f.facility, keyword: f.keyword, productName: f.productName }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json); setOptKey('');
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }
  useEffect(() => {
    const fromQuery = (q: string): Form => ({ ...form, facility: q.split(' ')[0], keyword: q, productName: q.split(' ').slice(1).join(' ') });
    const pending = (window as any).__lmQuery;
    (window as any).__lmQuery = null;
    if (pending?.page === '/own') { const f = fromQuery(pending.q); setForm(f); search(f); }
    else if (first) search(fromTarget(first));
    const onQ = (e: Event) => { const d = (e as CustomEvent).detail; if (d?.page === '/own') { const f = fromQuery(d.q); setForm(f); search(f); } };
    addEventListener(PALETTE_EVENT, onQ);
    return () => removeEventListener(PALETTE_EVENT, onQ);
    /* eslint-disable-next-line */
  }, []);

  async function saveTarget() {
    const res = await fetch('/api/targets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, supplyPrice: Number(form.supplyPrice) }) });
    const t = await res.json();
    if (res.ok) setTargets((ts) => [t, ...ts]); else setErr(t.error);
  }
  async function removeTarget(id: string) {
    await fetch(`/api/targets?id=${id}`, { method: 'DELETE' });
    setTargets((ts) => ts.filter((t) => t.id !== id));
  }

  const supplyPrice = Number(form.supplyPrice) || undefined;
  // 검색 결과 + 이미 저장된 실제 수집분(노출 모니터링 포함) 중 같은 시설·상품 키워드
  const rows: Listing[] = useMemo(() => {
    const toks = form.keyword.split(/\s+/).filter((w) => w.length > 1 && w !== form.facility);
    const stored = listings.filter((l) => l.origin === 'live' && l.facility === form.facility && (!toks.length || toks.some((w) => l.title.replace(/\s/g, '').includes(w))));
    const m = new Map<string, Listing>();
    for (const l of [...(result?.listings ?? []), ...stored]) if (!m.has(l.id)) m.set(l.id, l);
    return [...m.values()];
  }, [result, listings, form.facility, form.keyword]);
  const allConfirmed = rows.filter((r) => r.matchType === '확인됨');
  // 비교 기준 옵션: 상품명이 아니라 권종·연령·이용일 옵션이 같은 상품끼리만 공급가와 비교
  const optionGroups = byOption(allConfirmed);
  const [optKey, setOptKey] = useState<string>('');
  const effKey = optKey === '*' ? '' : optKey || optionGroups[0]?.optionKey || '';
  const confirmed = effKey ? allConfirmed.filter((r) => r.optionKey === effKey) : allConfirmed;
  const stats = priceStats(confirmed);
  const chans = byChannel(confirmed);
  const belowCount = confirmed.filter((r) => r.status === '판매 중' && supplyPrice && r.price < supplyPrice).length;
  const newCh = newChannelsSince(confirmed, history, form.startedAt, form.supplyChannel);
  const dups = duplicateGroups(rows);
  const series = useMemo(() => dailySeries(history, new Set(confirmed.map((r) => r.id))), [history, confirmed]);
  const topChannels = chans.slice(0, 5).map((c) => c.channel);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <div className="topbar">
        <div><h1>우리 시설 노출 모니터링</h1><p>특정 채널에 공급한 상품이 다른 온라인 판매처에 어떻게 재판매·노출되고 있는지 추적합니다.</p></div>
      </div>
      <SampleBanner show={!liveReady} />

      <div className="card">
        <h2>공급 상품 정보 입력</h2>
        <div className="form-row" style={{ gridTemplateColumns: '1fr 1.3fr 1fr 1fr 2fr 1fr auto auto' }}>
          <div className="field"><label>시설명</label><input value={form.facility} onChange={set('facility')} /></div>
          <div className="field"><label>상품명</label><input value={form.productName} onChange={set('productName')} placeholder="오션월드 종일권" /></div>
          <div className="field"><label>공급 채널</label><select value={form.supplyChannel} onChange={set('supplyChannel')}>{CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="field"><label>기준 공급가격(원)</label><input type="number" value={form.supplyPrice} onChange={set('supplyPrice')} placeholder="25000" /></div>
          <div className="field"><label>상품 키워드</label><input value={form.keyword} onChange={set('keyword')} placeholder="비발디파크 오션월드 종일권" onKeyDown={(e) => e.key === 'Enter' && search()} /></div>
          <div className="field"><label>공급 시작일</label><input type="date" value={form.startedAt} onChange={set('startedAt')} /></div>
          <button className="btn primary" onClick={() => search()} disabled={loading}>{loading ? <Loader2 size={15} className="spin" /> : <Search size={15} />}검색</button>
          <button className="btn" onClick={saveTarget} title="매일 자동 수집 대상으로 저장"><Save size={15} />추적 저장</button>
        </div>
        {err && <div style={{ color: 'var(--bad)', marginTop: 8 }}>{err}</div>}
        <div className="small muted" style={{ marginTop: 10 }}>공급 채널만이 아니라 전체 모니터링 채널(오픈마켓·종합몰·여행 플랫폼)을 함께 검색합니다. 시설명·키워드·권종·연령 옵션이 일치하면 <b>확인된 노출</b>, 일부만 일치하면 <b>추정 유사상품</b>으로 분리합니다.</div>
        {!!targets.length && (
          <div className="chips" style={{ marginTop: 12 }}>
            <span className="small muted" style={{ alignSelf: 'center' }}>추적 중인 공급 상품</span>
            {targets.map((t) => (
              <span key={t.id} className="chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                <span onClick={() => { const f = fromTarget(t); setForm(f); search(f); }}>{t.productName} · {channelName(t.supplyChannel)} {won(t.supplyPrice)}</span>
                <Trash2 size={12} onClick={() => removeTarget(t.id)} style={{ cursor: 'pointer' }} />
              </span>
            ))}
          </div>
        )}
      </div>

      {result && (
        <>
          <div className="mt"><SearchStatus statuses={result.statuses} errors={result.errors} mode={result.mode} /></div>
          <div className="card strip mt" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <b style={{ fontSize: 13 }}>비교 기준 옵션</b>
            <div className="chips">
              {optionGroups.map((o) => <button key={o.optionKey} className={`chip ${effKey === o.optionKey ? 'on' : ''}`} onClick={() => setOptKey(o.optionKey)}>{o.label} <span className="muted">{o.count}</span></button>)}
              <button className={`chip ${optKey === '*' ? 'on' : ''}`} onClick={() => setOptKey('*')}>전체 옵션 혼합</button>
            </div>
            <span className="small muted">공급 상품과 같은 옵션(권종·대인/소인·이용일)끼리 비교해야 정확합니다.</span>
          </div>
          <div className="grid g6 mt">
            <Stat label="기준 공급가격" value={won(supplyPrice)} hint={`${channelName(form.supplyChannel)} 공급`} />
            <Stat accent label="온라인 최저 판매가" value={won(stats.min)} hint={chans[0] ? `${chans[0].name}` : '-'} />
            <Stat label="공급가 대비 최저가 차이" value={stats.min != null && supplyPrice ? <span className={stats.min < supplyPrice ? 'neg' : ''}>{stats.min - supplyPrice > 0 ? '+' : ''}{won(stats.min - supplyPrice)}</span> : '-'} hint={`평균 ${won(stats.avg)} · 최고 ${won(stats.max)}`} />
            <Stat label="공급가 미만 판매" value={<span className={belowCount ? 'neg' : ''}>{belowCount}건</span>} hint="확인된 노출 · 판매 중 기준" />
            <Stat label="채널별 가격 편차" value={won(stats.stdev)} hint={`최고-최저 ${won(stats.spread)}`} />
            <Stat label="공급 이후 신규 노출 채널" value={`${newCh.length}개`} hint={newCh.map(channelName).join(', ') || '없음'} />
          </div>

          <InsightPanel className="mt" items={ownInsights(confirmed, supplyPrice, form.supplyChannel, newCh)} />

          <div className="card mt">
            <h2>채널별 노출 비교 <span className="sub">확인된 노출 · 채널별 최저가 · 공급가 미만은 붉게 표시</span></h2>
            <div className="ch-cards">
              {chans.map((c, i) => (
                <div key={c.channel} className={`ch-card ${i === 0 ? 'min' : ''} ${supplyPrice && c.min < supplyPrice ? 'below' : ''}`}>
                  <div className="nm">{c.name}{i === 0 && <span className="badge b-min">최저가</span>}{c.channel === form.supplyChannel && <span className="badge b-confirmed">공급처</span>}</div>
                  <div className="pr">{won(c.min)}</div>
                  <div className="meta">{c.count}건 · 평균 {won(c.avg)}</div>
                  {supplyPrice && <div className="meta">공급가 대비 <span className={c.min < supplyPrice ? 'neg' : 'pos'}>{c.min - supplyPrice > 0 ? '+' : ''}{won(c.min - supplyPrice)}</span></div>}
                </div>
              ))}
              {!chans.length && <div className="empty">확인된 노출이 없습니다.</div>}
            </div>
          </div>

          <div className="grid g2 mt">
            <div className="card">
              <h2>채널별 최저 판매가 vs 공급가</h2>
              <ChannelPriceChart data={chans.map((c) => ({ name: c.name, min: c.min }))} refPrice={supplyPrice} refLabel="공급가" />
            </div>
            <div className="card">
              <h2>채널별 가격 추이 <span className="sub">최저가 상위 5개 채널 · 일자별 최저가</span></h2>
              {series.data.length ? <HistoryChart data={series.data} channels={topChannels} refPrice={supplyPrice} height={280} /> : <div className="empty">이력이 아직 없습니다. 매일 자동 수집 후 표시됩니다.</div>}
            </div>
          </div>

          {!!dups.length && (
            <div className="card mt">
              <h2>중복 노출 감지 <span className="sub">동일 판매자가 동일 옵션 상품을 여러 채널에 등록</span></h2>
              <table className="data">
                <thead><tr><th>판매자</th><th>옵션</th><th>노출 채널</th><th className="num">가격 범위</th></tr></thead>
                <tbody>{dups.map((g, i) => (
                  <tr key={i}><td><b>{g[0].seller}</b></td><td className="small">{optionLabel(g[0].options)}</td>
                    <td>{[...new Set(g.map((x) => x.channel))].map((c) => <span key={c} className="badge b-dup" style={{ marginRight: 4 }}>{channelName(c)}</span>)}</td>
                    <td className="num">{won(Math.min(...g.map((x) => x.price)))} ~ {won(Math.max(...g.map((x) => x.price)))}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}

          <div className="card mt">
            <h2>노출 상품 목록 <span className="sub">이미지·상품명·판매페이지 버튼 클릭 시 실제 판매 페이지로 이동</span></h2>
            <ListingTable rows={rows} supplyPrice={supplyPrice} showFacility={false} exportTitle={`${form.facility}_${form.productName}_노출현황`} />
          </div>
        </>
      )}
    </>
  );
}
