'use client';
import { useEffect, useMemo, useState } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { byChannel, byFacility, byOption, dailySeries, priceStats } from '@/lib/analysis';
import { won } from '@/lib/format';
import { channelName } from '@/lib/channels';
import type { AllData } from '@/lib/server-data';
import type { FacilitySearchResult } from '@/lib/search';
import ListingTable from '../ListingTable';
import { PALETTE_EVENT } from '../CommandPalette';
import SearchStatus from '../SearchStatus';
import InsightPanel from '../InsightPanel';
import { competitorInsights } from '@/lib/insights';
import { ChannelPriceChart, HistoryChart, PairBarChart, SingleBarChart } from '../charts';
import { SampleBanner, Stat } from '../ui';

const EXAMPLES = ['캐리비안베이', '롯데월드 어드벤처', '에버랜드', '서울랜드', '비발디파크 오션월드', '웅진플레이도시', '테르메덴', '아쿠아필드'];

export default function CompetitorView({ listings, history, settings, liveReady, pcData: local }: AllData) {
  const chips = local && settings.competitorFacilities.length ? settings.competitorFacilities : EXAMPLES;
  const [q, setQ] = useState(settings.competitorFacilities[0] ?? '캐리비안베이');
  const [facility, setFacility] = useState('');
  const [result, setResult] = useState<FacilitySearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [cmpOption, setCmpOption] = useState('');

  const [dealOnly, setDealOnly] = useState(true);
  async function search(name = q) {
    const f = name.trim();
    if (!f) return;
    if (local) {
      // PC 버전: API 검색 없이, 등록한 모니터링 URL에서 실제 수집한 상품만 사용
      setErr(''); setQ(f); setFacility(f);
      setResult({ mode: 'live', listings: [], statuses: [], errors: [], searchedAt: new Date().toISOString() });
      return;
    }
    setErr(''); setLoading(true); setQ(f);
    try {
      // '비발디파크 오션월드'처럼 시설+세부시설을 입력하면 첫 단어를 시설명, 전체를 키워드로 사용
      const fac = EXAMPLES.includes(f) && f.includes(' ') && !f.startsWith('롯데월드') ? f.split(' ')[0] : f;
      const res = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ facility: fac, keyword: f }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json); setFacility(fac);
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }
  useEffect(() => {
    // ⌘K 통합 검색에서 넘어온 시설명이 있으면 그 시설로 바로 조사
    const pending = (window as any).__lmQuery;
    (window as any).__lmQuery = null;
    search(pending?.page === '/competitor' ? pending.q : undefined);
    const onQ = (e: Event) => { const d = (e as CustomEvent).detail; if (d?.page === '/competitor') search(d.q); };
    addEventListener(PALETTE_EVENT, onQ);
    return () => removeEventListener(PALETTE_EVENT, onQ);
    /* eslint-disable-next-line */
  }, []);

  // 검색 결과 + 이미 저장된 실제 수집분(노출 모니터링 포함)을 합쳐 표시
  const rows = useMemo(() => {
    const fac = (facility || q).trim();
    const stored = fac ? listings.filter((l) => l.origin === 'live' && (l.facility === fac || l.facility.includes(fac) || fac.includes(l.facility) || l.title.includes(fac))) : [];
    const m = new Map<string, (typeof stored)[number]>();
    for (const l of [...(result?.listings ?? []), ...stored]) if (!m.has(l.id)) m.set(l.id, l);
    const all = [...m.values()].filter((l) => !local || l.exposure);
    // 등록 링크에서 확인한 판매가는 특가 여부와 상관없이 항상 포함
    return local && dealOnly ? all.filter((l) => l.exposure?.isDeal || l.exposure?.pageType === '가격 링크') : all;
  }, [result, listings, facility, q, local, dealOnly]);
  const facAll = useMemo(() => { const fac = (facility || q).trim(); return listings.filter((l) => l.exposure && (l.facility === fac || l.facility.includes(fac) || fac.includes(l.facility))); }, [listings, facility, q]);
  const lastSeen = facAll.reduce((a, l) => (l.collectedAt > a ? l.collectedAt : a), '');
  const stats = priceStats(rows);
  const chans = byChannel(rows);
  const opts = byOption(rows);
  const series = useMemo(() => dailySeries(history, new Set(rows.map((r) => r.id))), [history, rows]);

  // 경쟁시설 간 비교 (저장된 전체 데이터 기준) – 동일 옵션 선택 시 같은 옵션끼리만 비교
  const allOptionKeys = useMemo(() => byOption(listings).filter((o) => o.count >= 3).map((o) => o), [listings]);
  const cmpRows = cmpOption ? listings.filter((l) => l.optionKey === cmpOption) : listings;
  const facCmp = byFacility(cmpRows).sort((a, b) => (a.min ?? 0) - (b.min ?? 0));

  return (
    <>
      <div className="topbar">
        <div><h1>경쟁시설 가격 모니터링</h1><p>{local ? '등록한 모니터링 URL에서 실제로 확인한 경쟁시설 상품·특가를 보여줍니다. (API 미사용)' : '시설명을 입력하면 온라인 판매채널별 가격·옵션·판매처를 조사합니다.'}</p></div>
      </div>
      <SampleBanner show={!liveReady} text="아래 가격은 화면 설계를 위한 가상 예시이며 실제 판매 가격이 아닙니다. API 키를 설정하면 실제 수집 데이터로 바뀝니다." />
      <div className="card">
        <h2>시설 조사 <span className="sub">시설명을 직접 입력하거나 아래에서 선택</span></h2>
        <div className="form-row" style={{ gridTemplateColumns: '1fr auto' }}>
          <div className="field"><label>시설명 (직접 입력 가능)</label><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} placeholder="예: 캐리비안베이" /></div>
          <button className="btn primary" onClick={() => search()} disabled={loading}>{loading ? <Loader2 size={15} /> : <Search size={15} />}조사하기</button>
        </div>
        <div className="chips" style={{ marginTop: 10 }}>
          {chips.map((e) => <button key={e} className={`chip ${facility && q === e ? 'on' : ''}`} onClick={() => search(e)}>{e}</button>)}
        </div>
        {err && <div style={{ color: 'var(--bad)', marginTop: 8 }}>{err}</div>}
      </div>

      {result && (
        <>
          {local ? (
            <div className="card strip mt" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="small"><b>데이터 출처</b> 등록 URL 노출 수집(실제 브라우저) · 최종 확인 {lastSeen ? new Date(lastSeen).toLocaleString('ko-KR') : '없음'}</span>
              <span className="small muted">{q} 상품 {facAll.length}개 중 특가 {facAll.filter((l) => l.exposure?.isDeal).length}개</span>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                <button className={`chip ${dealOnly ? 'on' : ''}`} onClick={() => setDealOnly(true)}>특가만</button>
                <button className={`chip ${!dealOnly ? 'on' : ''}`} onClick={() => setDealOnly(false)}>노출 상품 전체</button>
                <a className="btn sm" href="/exposure">노출 수집 화면 →</a>
              </span>
            </div>
          ) : <div className="mt"><SearchStatus statuses={result.statuses} errors={result.errors} mode={result.mode} /></div>}
          {local && (
            <div className="card mt"><h2>{q} 특가 노출 <span className="sub">특가 판단: 특가·기획전 페이지, 구좌명·상품명의 특가/세일/딜/타임 표기, 할인율 20% 이상</span></h2>
              <div className="table-wrap"><table className="data">
                <thead><tr><th>채널 · 페이지</th><th>노출 구좌</th><th className="num">구좌 순서</th><th>상품명</th><th className="num">판매가</th><th className="num">할인율</th><th>특가 근거</th><th>최근 확인</th><th>상세</th></tr></thead>
                <tbody>{facAll.filter((l) => l.exposure?.isDeal).sort((a, b) => a.price - b.price).map((l) => (
                  <tr key={l.id}><td className="small"><b>{channelName(l.channel)}</b><div className="muted">{l.exposure!.page}</div></td><td className="small">{l.exposure!.section}{l.exposure!.isAd && <span className="badge b-off" style={{ marginLeft: 4 }}>AD</span>}</td>
                    <td className="num">{l.exposure!.positionInSection}</td><td className="small title-cell">{l.title}</td><td className="num"><b>{won(l.price)}</b></td>
                    <td className="num">{l.originalPrice ? `${Math.round((1 - l.price / l.originalPrice) * 100)}%` : '-'}</td><td className="small">{l.exposure!.dealReason}</td>
                    <td className="small">{new Date(l.collectedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}{l.status !== '판매 중' && <div className="muted">노출 종료</div>}</td>
                    <td>{l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer">열기</a> : '-'}</td></tr>))}
                  {!facAll.some((l) => l.exposure?.isDeal) && <tr><td colSpan={9} className="muted small" style={{ textAlign: 'center', padding: 24 }}>{facAll.length ? '노출은 확인됐지만 특가로 판단된 상품은 없습니다.' : '등록한 URL에서 이 경쟁시설 상품이 아직 확인되지 않았습니다. [상품 노출 구좌]에서 데이터 수집을 실행하거나 경쟁시설이 노출되는 특가·여행 페이지 URL을 추가하세요.'}</td></tr>}
                </tbody></table></div></div>
          )}
          {local && (
            <div className="card mt"><h2>{q} 등록 링크 판매가 <span className="sub">[가격 수집 설정]에 등록한 사이트별 링크에서 화면에 노출된 가격</span><a className="btn sm" style={{ marginLeft: 'auto' }} href="/settings">링크 등록·가격 수집 →</a></h2>
              <div className="table-wrap"><table className="data">
                <thead><tr><th>채널</th><th>링크 메모</th><th>상품명</th><th className="num">판매가</th><th className="num">정가 · 할인</th><th>가격 근거</th><th>확인 시각</th><th>상세</th></tr></thead>
                <tbody>{facAll.filter((l) => l.exposure?.pageType === '가격 링크').sort((a, b) => a.price - b.price).map((l) => (
                  <tr key={l.id}><td className="small"><b>{channelName(l.channel)}</b></td><td className="small">{l.exposure!.page}</td><td className="small title-cell">{l.title}</td>
                    <td className="num"><b>{won(l.price)}</b></td><td className="num small">{l.originalPrice ? <>{won(l.originalPrice)} · {Math.round((1 - l.price / l.originalPrice) * 100)}%</> : '-'}</td>
                    <td className="small">{l.exposure!.section}</td><td className="small">{new Date(l.collectedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    <td>{l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer">열기</a> : '-'}</td></tr>))}
                  {!facAll.some((l) => l.exposure?.pageType === '가격 링크') && <tr><td colSpan={8} className="muted small" style={{ textAlign: 'center', padding: 24 }}>이 시설로 등록한 링크의 가격이 아직 없습니다. [가격 수집 설정]에서 야놀자·롯데ON·쿠팡·네이버플레이스·G마켓 링크를 넣고 [가격 수집]을 눌러 주세요.</td></tr>}
                </tbody></table></div></div>
          )}
          <div className="grid g6 mt">
            <Stat accent label={`${q} 최저가`} value={won(stats.min)} hint={chans[0]?.name} />
            <Stat label="전체 채널 평균가" value={won(stats.avg)} hint={`${stats.count}건 기준`} />
            <Stat label="최고가" value={won(stats.max)} hint={chans.length ? [...chans].sort((a, b) => b.max - a.max)[0].name : '-'} />
            <Stat label="최고가-최저가 차이" value={won(stats.spread)} />
            <Stat label="판매 채널 수" value={`${chans.length}개`} />
            <Stat label="옵션 종류" value={`${opts.length}개`} hint="권종·연령·이용일·인원 조합" />
          </div>
          <InsightPanel className="mt" items={competitorInsights(q, rows)} />
          <div className="grid g2 mt">
            <div className="card"><h2>채널별 최저가 <span className="sub">점선 = 전체 평균가</span></h2>
              <ChannelPriceChart data={chans.map((c) => ({ name: c.name, min: c.min }))} refPrice={stats.avg} refLabel="평균" /></div>
            <div className="card"><h2>채널별 평균 할인율 <span className="sub">정상가 확인 가능한 상품 기준</span></h2>
              <SingleBarChart data={chans.filter((c) => c.avgDiscount != null).map((c) => ({ name: c.name, d: c.avgDiscount }))} dataKey="d" name="평균 할인율" fmt={(v) => `${v}%`} height={280} /></div>
          </div>
          <div className="grid g2 mt">
            <div className="card">
              <h2>옵션별 가격 비교 <span className="sub">상품명이 아니라 권종·연령·이용일·인원 옵션 기준</span></h2>
              <table className="data">
                <thead><tr><th>옵션</th><th className="num">최저가</th><th className="num">평균가</th><th className="num">최고가</th><th className="num">상품/채널</th></tr></thead>
                <tbody>{opts.map((o) => <tr key={o.optionKey}><td><b>{o.label}</b></td><td className="num"><b>{won(o.min)}</b></td><td className="num">{won(o.avg)}</td><td className="num">{won(o.max)}</td><td className="num">{o.count}건 / {o.channels}개</td></tr>)}</tbody>
              </table>
            </div>
            <div className="card"><h2>날짜별 가격 변동 <span className="sub">최저가 상위 5개 채널</span></h2>
              {series.data.length ? <HistoryChart data={series.data} channels={chans.slice(0, 5).map((c) => c.channel)} height={280} /> : <div className="empty">이력 없음</div>}</div>
          </div>
          <div className="card mt">
            <h2>{q} 판매 상품 <span className="sub">이미지·링크 클릭 시 판매 페이지 이동</span></h2>
            <ListingTable rows={rows} showFacility={false} exportTitle={`${q}_판매현황`} />
          </div>
        </>
      )}

      <div className="card mt">
        <h2>경쟁시설 간 가격 비교
          <select value={cmpOption} onChange={(e) => setCmpOption(e.target.value)} style={{ marginLeft: 'auto', height: 32, borderRadius: 8, border: '1px solid var(--line)', padding: '0 8px' }}>
            <option value="">전체 옵션 (혼합)</option>
            {allOptionKeys.map((o) => <option key={o.optionKey} value={o.optionKey}>동일 옵션: {o.label}</option>)}
          </select>
        </h2>
        <div className="grid g2">
          <PairBarChart data={facCmp.map((f) => ({ name: f.facility.replace(' 어드벤처', ''), min: f.min, avg: f.avg }))} a={{ key: 'min', name: '최저가' }} b={{ key: 'avg', name: '평균가' }} />
          <table className="data">
            <thead><tr><th>시설</th><th className="num">최저가</th><th className="num">평균가</th><th className="num">최고가</th><th className="num">평균 할인율</th><th className="num">채널</th></tr></thead>
            <tbody>{facCmp.map((f) => <tr key={f.facility}><td><b>{f.facility}</b></td><td className="num"><b>{won(f.min)}</b></td><td className="num">{won(f.avg)}</td><td className="num">{won(f.max)}</td><td className="num">{f.avgDiscount != null ? `${f.avgDiscount}%` : '-'}</td><td className="num">{f.channels}개</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </>
  );
}
