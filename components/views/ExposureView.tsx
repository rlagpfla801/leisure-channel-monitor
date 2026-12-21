'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Camera, Download, Globe, Loader2, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import InsightPanel from '../InsightPanel';
import type { ExposureInsight } from '@/lib/exposure/insights';
import type { CollectRun, Exposure, ExposureDb, PageRun, PageType, WatchTarget } from '@/lib/exposure/types';

type Data = ExposureDb & { insights: ExposureInsight[]; local: boolean; shared?: boolean; syncedAt?: string | null };
const OWN = '#1e61f0';
const COMP = '#f47230';
const PAGE_TYPES: PageType[] = ['메인', '카테고리', '특가', '기획전', '여행', '기타'];
const STATUS: Record<PageRun['status'], [string, string]> = {
  success: ['수집 성공', 'b-on'], no_products: ['미발견', 'b-pending'], blocked: ['접근 제한', 'b-off'], failed: ['수집 실패', 'b-off'],
};
const fmt = (s?: string | null) => (s ? new Date(s).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');
const won = (n: number | null) => (n == null ? '-' : `${n.toLocaleString('ko-KR')}원`);
const TABS = ['종합 현황', '채널·구좌', '경쟁사', '노출 이력', 'URL·키워드·필터 설정'] as const;

function SideTag({ side }: { side: Exposure['side'] }) {
  return <span className="badge" style={{ background: side === 'own' ? '#eaf1ff' : '#fff1ea', color: side === 'own' ? OWN : '#c4501b' }}>{side === 'own' ? '자사' : '경쟁사'}</span>;
}

export default function ExposureView() {
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>('종합 현황');
  const [busy, setBusy] = useState(false);
  const [scope, setScope] = useState<'all' | 'cq' | 'base'>('all');
  const [msg, setMsg] = useState<{ t: 'ok' | 'err'; s: string } | null>(null);
  const load = useCallback(async () => setD(await (await fetch('/api/exposure', { cache: 'no-store' })).json()), []);
  useEffect(() => { load(); }, [load]);

  async function collect() {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/exposure/collect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(scope === 'all' ? {} : { targetIds: d!.targets.filter((t) => t.enabled && (scope === 'cq') === t.id.startsWith('t-cq-')).map((t) => t.id) }) });
      const j = await res.json();
      if (!res.ok) setMsg({ t: 'err', s: j.error });
      else {
        const run = j.run as CollectRun;
        const ok = run.pages.filter((p) => p.status === 'success').length;
        setMsg({ t: ok ? 'ok' : 'err', s: `수집 완료: ${run.pages.length}개 페이지 중 성공 ${ok} · 자사 ${run.pages.reduce((a, p) => a + p.items.filter((i) => i.side === 'own').length, 0)}개 · 경쟁사 ${run.pages.reduce((a, p) => a + p.items.filter((i) => i.side === 'competitor').length, 0)}개` });
      }
      await load();
    } finally { setBusy(false); }
  }

  if (!d) return <div className="topbar"><div><h1>노출 모니터링</h1><p>불러오는 중…</p></div></div>;
  const last = d.runs[0];
  return (
    <>
      <div className="topbar">
        <div><h1>노출 모니터링</h1><p>등록한 채널 페이지에서 자사·경쟁사 상품이 어느 구좌, 몇 번째에 노출되는지 실제 브라우저로 확인합니다.</p></div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="small muted">최종 수집 {fmt(last?.finishedAt)}</span>
          <a className="btn" href="/api/exposure/export"><Download size={15} />엑셀</a>
          {d.local && <><select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} style={{ height: 32, border: '1px solid var(--line)', borderRadius: 7, padding: '0 8px', fontSize: 13 }} title="수집 범위">
            <option value="all">전체 URL ({d.targets.filter((t) => t.enabled).length}개)</option>
            <option value="cq">경쟁사 검색만 ({d.targets.filter((t) => t.enabled && t.id.startsWith('t-cq-')).length}개)</option>
            <option value="base">경쟁사 검색 제외 ({d.targets.filter((t) => t.enabled && !t.id.startsWith('t-cq-')).length}개)</option>
          </select>
          <button className="btn primary" onClick={collect} disabled={busy || !d.local}>{busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}{busy ? '수집 중… (브라우저 창을 닫지 마세요)' : '데이터 수집'}</button></>}
        </div>
      </div>
      {!d.local && d.shared && <div className="sample-banner" style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--ink-2)' }}><Globe size={14} /> 팀 공유용 웹 화면입니다. PC 버전에서 {fmt(d.syncedAt)}에 보낸 최신 데이터를 보여줍니다. 수집·URL 설정은 PC 버전에서 합니다.</div>}
      {!d.local && !d.shared && <div className="sample-banner"><AlertTriangle size={14} /> 이 화면의 수집 기능은 PC에서 실행한 홈페이지에서만 동작합니다. 폴더의 <b>&nbsp;홈페이지_실행&nbsp;</b> 파일로 실행해 주세요. (웹 배포판은 브라우저를 띄울 수 없습니다)</div>}
      {msg && <div className="sample-banner" style={msg.t === 'ok' ? { background: 'var(--good-bg)', borderColor: '#a7f3d0', color: 'var(--good)' } : undefined}>{msg.s}</div>}
      <div className="seg" style={{ marginBottom: 16, marginLeft: 0 }}>{TABS.filter((t) => d.local || t !== 'URL·키워드·필터 설정').map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === '종합 현황' && <Overview d={d} />}
      {tab === '채널·구좌' && <Channels d={d} />}
      {tab === '경쟁사' && <Competitors d={d} />}
      {tab === '노출 이력' && <History d={d} />}
      {tab === 'URL·키워드·필터 설정' && <SettingsPanel d={d} reload={load} />}
    </>
  );
}

function Kpis({ d }: { d: Data }) {
  const last = d.runs[0];
  const active = d.exposures.filter((e) => e.active);
  const ended = last ? d.exposures.filter((e) => !e.active && e.endedAt && e.endedAt >= last.startedAt).length : 0;
  const pages = last?.pages ?? [];
  const rate = pages.length ? Math.round((pages.filter((p) => p.status === 'success').length / pages.length) * 100) : null;
  const k = [
    ['모니터링 채널', new Set(d.targets.filter((t) => t.enabled).map((t) => t.channel)).size + '개', ''],
    ['등록 URL', d.targets.filter((t) => t.enabled).length + '개', `전체 ${d.targets.length}개`],
    ['자사 노출 상품', active.filter((e) => e.side === 'own').length + '개', '최근 수집 기준'],
    ['경쟁사 노출 상품', active.filter((e) => e.side === 'competitor').length + '개', '최근 수집 기준'],
    ['신규 노출', active.filter((e) => e.newInLastRun).length + '개', '직전 수집 대비'],
    ['노출 종료', ended + '개', '직전 수집 대비'],
    ['수집 성공률', rate == null ? '-' : rate + '%', last ? `${pages.filter((p) => p.status === 'success').length}/${pages.length} 페이지` : '수집 전'],
  ];
  return <div className="grid" style={{ gridTemplateColumns: 'repeat(7, minmax(0,1fr))' }}>{k.map(([l, v, h], i) => <div key={l} className={`stat ${i === 2 ? 'accent' : ''}`}><div className="label">{l}</div><div className="value">{v}</div><div className="hint">{h || '\u00a0'}</div></div>)}</div>;
}

function RunStatus({ run }: { run?: CollectRun }) {
  if (!run) return <div className="card mt"><h2>최근 수집 결과</h2><p className="small muted">아직 수집하지 않았습니다. 오른쪽 위 [데이터 수집]을 눌러 주세요. 수집 전에는 어떤 데이터도 표시하지 않습니다.</p></div>;
  return (
    <div className="card mt">
      <h2>최근 수집 결과 <span className="sub">{fmt(run.finishedAt)} · 비로그인 새 브라우저 기준 (로그인·개인화 노출과 다를 수 있음)</span></h2>
      <div className="table-wrap"><table className="data">
        <thead><tr><th>페이지</th><th>결과</th><th className="num">전체 상품</th><th className="num">구좌</th><th className="num">자사</th><th className="num">경쟁사</th><th>사유 · robots.txt</th><th>캡처</th></tr></thead>
        <tbody>{run.pages.map((p) => (
          <tr key={p.targetId + p.finishedAt}>
            <td><b>{p.label}</b><div className="small muted">{p.channel} · {p.pageType}</div></td>
            <td><span className={`badge ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span></td>
            <td className="num">{p.totalProducts}</td><td className="num">{p.sections.length}</td>
            <td className="num">{p.items.filter((i) => i.side === 'own').length}</td><td className="num">{p.items.filter((i) => i.side === 'competitor').length}</td>
            <td className="small">{p.reason && <div>{p.reason}</div>}{!!p.filteredOut && <div>객실 등 필터 제외 {p.filteredOut}개</div>}<div className="muted">{p.robots?.summary}</div></td>
            <td>{p.screenshot ? <a className="btn sm" href={`/api/exposure/shot/${p.screenshot}`} target="_blank" rel="noopener noreferrer"><Camera size={13} />보기</a> : '-'}</td>
          </tr>))}</tbody>
      </table></div>
      <p className="small muted" style={{ margin: '8px 0 0' }}>미발견 = 페이지는 열렸지만 상품 카드를 못 찾음 · 접근 제한 = 사이트가 차단·보안 확인 화면을 보여 즉시 중단 · 수집 실패 = 페이지를 열지 못함. 키워드 상품이 없으면 &apos;미노출&apos;로 봅니다.</p>
    </div>
  );
}

function ExposureTable({ rows, title }: { rows: Exposure[]; title: string }) {
  const [side, setSide] = useState<'all' | 'own' | 'competitor'>('all');
  const [state, setState] = useState<'active' | 'ended' | 'new' | 'all'>('active');
  const list = rows.filter((e) => (side === 'all' || e.side === side) && (state === 'all' || (state === 'active' ? e.active : state === 'ended' ? !e.active : e.active && e.newInLastRun)))
    .sort((a, b) => a.label.localeCompare(b.label) || a.positionOnPage - b.positionOnPage);
  return (
    <div className="card mt">
      <h2>{title} <span className="sub">{list.length}개</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {(['all', 'own', 'competitor'] as const).map((s) => <button key={s} className={`chip ${side === s ? 'on' : ''}`} onClick={() => setSide(s)}>{{ all: '전체', own: '자사', competitor: '경쟁사' }[s]}</button>)}
          <span style={{ width: 8 }} />
          {(['active', 'new', 'ended', 'all'] as const).map((s) => <button key={s} className={`chip ${state === s ? 'on' : ''}`} onClick={() => setState(s)}>{{ active: '노출 중', new: '신규', ended: '노출 종료', all: '전체 기간' }[s]}</button>)}
        </span>
      </h2>
      <div className="table-wrap"><table className="data">
        <thead><tr><th>채널 · 페이지</th><th>노출 구좌</th><th className="num">구좌 순서</th><th className="num">페이지 순서</th><th>구분</th><th>브랜드</th><th>상품명</th><th className="num">판매가</th><th className="num">할인율</th><th>최초 확인</th><th>최근 확인</th><th>상태</th><th>상세</th></tr></thead>
        <tbody>{list.map((e) => (
          <tr key={e.key}>
            <td className="small"><b>{e.channel}</b><div className="muted">{e.label}</div></td>
            <td className="small">{e.section}{e.isAd && <span className="badge b-off" style={{ marginLeft: 4 }}>AD</span>}</td>
            <td className="num">{e.positionInSection}</td>
            <td className="num">{e.positionOnPage}{e.prevPositionOnPage != null && e.prevPositionOnPage !== e.positionOnPage && <div className="small" style={{ color: e.positionOnPage < e.prevPositionOnPage ? 'var(--good)' : '#c0262d' }}>{e.positionOnPage < e.prevPositionOnPage ? '▲' : '▼'} {e.prevPositionOnPage}→</div>}</td>
            <td><SideTag side={e.side} /><div className="small muted">{e.keyword}</div></td>
            <td className="small">{e.brand ?? '-'}</td>
            <td className="small title-cell">{e.name ?? '-'}</td>
            <td className="num">{won(e.price)}</td>
            <td className="num">{e.discountRate != null ? `${e.discountRate}%` : '-'}</td>
            <td className="small">{fmt(e.firstSeen)}</td><td className="small">{fmt(e.lastSeen)}</td>
            <td>{e.active ? (e.newInLastRun ? <span className="badge b-live">신규 노출</span> : <span className="badge b-on">노출 중</span>) : <span className="badge b-off">노출 종료</span>}</td>
            <td>{e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer">열기</a> : '-'}</td>
          </tr>))}
          {!list.length && <tr><td colSpan={13} className="muted small" style={{ textAlign: 'center', padding: 24 }}>조건에 맞는 실제 수집 데이터가 없습니다.</td></tr>}
        </tbody>
      </table></div>
    </div>
  );
}

function Overview({ d }: { d: Data }) {
  return (
    <>
      <Kpis d={d} />
      <InsightPanel className="mt" title="영업 인사이트" items={d.insights.map((i) => ({ level: i.level, title: `[${i.kind}] ${i.title}`, detail: i.detail }))} />
      <RunStatus run={d.runs[0]} />
      <ExposureTable rows={d.exposures} title="자사·경쟁사 노출 상품" />
    </>
  );
}

function sectionRows(d: Data) {
  const m = new Map<string, { channel: string; label: string; section: string; own: number; comp: number; ownBest: number | null; ad: number }>();
  for (const e of d.exposures.filter((x) => x.active)) {
    const k = `${e.targetId}|${e.section}`;
    const r = m.get(k) ?? { channel: e.channel, label: e.label, section: e.section, own: 0, comp: 0, ownBest: null, ad: 0 };
    if (e.side === 'own') { r.own++; r.ownBest = Math.min(r.ownBest ?? 999, e.positionInSection); } else r.comp++;
    if (e.isAd) r.ad++;
    m.set(k, r);
  }
  return [...m.values()];
}

function Channels({ d }: { d: Data }) {
  const active = d.exposures.filter((e) => e.active);
  const chans = [...new Set(d.targets.map((t) => t.channel))];
  const byCh = chans.map((c) => ({ name: c, 자사: active.filter((e) => e.channel === c && e.side === 'own').length, 경쟁사: active.filter((e) => e.channel === c && e.side === 'competitor').length }));
  const byPage = d.targets.map((t) => ({ name: t.label, 자사: active.filter((e) => e.targetId === t.id && e.side === 'own').length, 경쟁사: active.filter((e) => e.targetId === t.id && e.side === 'competitor').length }));
  const secs = sectionRows(d).sort((a, b) => b.comp + b.own - (a.comp + a.own));
  return (
    <>
      <div className="grid g2">
        <div className="card"><h2>채널별 자사·경쟁사 노출 <span className="sub">노출 중 상품 수</span></h2>
          <ResponsiveContainer width="100%" height={240}><BarChart data={byCh}><CartesianGrid vertical={false} stroke="#eef1f6" /><XAxis dataKey="name" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} /><Tooltip /><Legend /><Bar dataKey="자사" fill={OWN} radius={[4, 4, 0, 0]} isAnimationActive={false} /><Bar dataKey="경쟁사" fill={COMP} radius={[4, 4, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer>
          <div className="small muted">{byCh.map((c) => `${c.name} 자사 비중 ${c.자사 + c.경쟁사 ? Math.round((c.자사 / (c.자사 + c.경쟁사)) * 100) : 0}%`).join(' · ')}</div>
        </div>
        <div className="card"><h2>페이지별 노출 <span className="sub">메인·여행·특가·기획전</span></h2>
          <ResponsiveContainer width="100%" height={240}><BarChart data={byPage}><CartesianGrid vertical={false} stroke="#eef1f6" /><XAxis dataKey="name" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} /><Tooltip /><Legend /><Bar dataKey="자사" fill={OWN} radius={[4, 4, 0, 0]} isAnimationActive={false} /><Bar dataKey="경쟁사" fill={COMP} radius={[4, 4, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer>
        </div>
      </div>
      <div className="card mt"><h2>구좌별 현황 <span className="sub">자사·경쟁사가 확인된 구좌</span></h2>
        <div className="table-wrap"><table className="data"><thead><tr><th>채널</th><th>페이지</th><th>노출 구좌</th><th className="num">자사</th><th className="num">경쟁사</th><th className="num">자사 최고 순서</th><th className="num">AD 표시</th><th>판단</th></tr></thead>
          <tbody>{secs.map((s) => <tr key={s.label + s.section}><td>{s.channel}</td><td>{s.label}</td><td><b>{s.section}</b></td><td className="num">{s.own}</td><td className="num">{s.comp}</td><td className="num">{s.ownBest ?? '-'}</td><td className="num">{s.ad}</td>
            <td>{s.own && !s.comp ? <span className="badge b-on">자사 단독</span> : !s.own ? <span className="badge" style={{ background: '#fff1ea', color: '#c4501b' }}>경쟁사만 노출</span> : <span className="badge b-unknown">경합</span>}</td></tr>)}
            {!secs.length && <tr><td colSpan={8} className="muted small" style={{ textAlign: 'center', padding: 24 }}>수집된 노출 구좌가 없습니다.</td></tr>}</tbody></table></div>
      </div>
      <PositionTrend d={d} />
    </>
  );
}

function PositionTrend({ d }: { d: Data }) {
  // 수집 회차별 자사 상품의 페이지 내 순서
  const runs = [...d.runs].reverse().slice(-14);
  const ownKeys = new Map<string, string>();
  for (const r of runs) for (const p of r.pages) for (const i of p.items) if (i.side === 'own') ownKeys.set(`${p.label}|${i.name}`, `${p.label} · ${i.name ?? ''}`.slice(0, 50));
  const rows = [...ownKeys.entries()].slice(0, 12).map(([k, name]) => ({ name, cells: runs.map((r) => { for (const p of r.pages) for (const i of p.items) if (`${p.label}|${i.name}` === k) return i.positionOnPage; return null; }) }));
  return (
    <div className="card mt"><h2>자사 상품 노출 순서 추이 <span className="sub">수집 회차별 페이지 내 순서 (빈칸 = 미노출 또는 수집 실패)</span></h2>
      <div className="table-wrap"><table className="data"><thead><tr><th>상품</th>{runs.map((r) => <th key={r.id} className="num">{fmt(r.finishedAt)}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><td className="small">{r.name}</td>{r.cells.map((c, i) => <td key={i} className="num">{c ?? ''}</td>)}</tr>)}
          {!rows.length && <tr><td colSpan={runs.length + 1} className="muted small" style={{ textAlign: 'center', padding: 24 }}>자사 노출 기록이 없습니다.</td></tr>}</tbody></table></div>
    </div>
  );
}

function Competitors({ d }: { d: Data }) {
  const active = d.exposures.filter((e) => e.active && e.side === 'competitor');
  const byKw = [...new Set(active.map((e) => e.keyword))].map((k) => { const l = active.filter((e) => e.keyword === k); return { k, n: l.length, secs: [...new Set(l.map((e) => `${e.channel} ${e.section}`))], minPrice: Math.min(...l.map((e) => e.price ?? Infinity)) }; }).sort((a, b) => b.n - a.n);
  const gaps = sectionRows(d).filter((s) => s.comp > 0 && s.own === 0);
  return (
    <>
      <div className="grid g2">
        <div className="card"><h2>경쟁사별 확보 구좌</h2>
          <div className="table-wrap"><table className="data"><thead><tr><th>경쟁사</th><th className="num">노출 상품</th><th>확보 구좌</th><th className="num">최저 판매가</th></tr></thead>
            <tbody>{byKw.map((r) => <tr key={r.k}><td><b>{r.k}</b></td><td className="num">{r.n}</td><td className="small">{r.secs.join(', ')}</td><td className="num">{Number.isFinite(r.minPrice) ? won(r.minPrice) : '-'}</td></tr>)}
              {!byKw.length && <tr><td colSpan={4} className="muted small" style={{ textAlign: 'center', padding: 24 }}>노출 중인 경쟁사 상품이 없습니다.</td></tr>}</tbody></table></div></div>
        <div className="card"><h2>경쟁사만 노출되는 구좌 <span className="sub">자사 미확인</span></h2>
          <div className="table-wrap"><table className="data"><thead><tr><th>채널 · 페이지</th><th>구좌</th><th className="num">경쟁사 상품</th></tr></thead>
            <tbody>{gaps.map((g) => <tr key={g.label + g.section}><td className="small">{g.channel} · {g.label}</td><td><b>{g.section}</b></td><td className="num">{g.comp}</td></tr>)}
              {!gaps.length && <tr><td colSpan={3} className="muted small" style={{ textAlign: 'center', padding: 24 }}>해당 구좌가 없습니다.</td></tr>}</tbody></table></div></div>
      </div>
      <ExposureTable rows={d.exposures.filter((e) => e.side === 'competitor')} title="경쟁사 노출 상품 · 신규 프로모션" />
    </>
  );
}

function History({ d }: { d: Data }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const runs = d.runs.filter((r) => (!from || r.finishedAt.slice(0, 10) >= from) && (!to || r.finishedAt.slice(0, 10) <= to));
  const rows = d.exposures.filter((e) => (!from || e.lastSeen.slice(0, 10) >= from) && (!to || e.firstSeen.slice(0, 10) <= to));
  return (
    <>
      <div className="card strip" style={{ display: 'flex', gap: 10, alignItems: 'end' }}>
        <div className="field"><label>시작일</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="field"><label>종료일</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <a className="btn" href="/api/exposure/export"><Download size={15} />엑셀 다운로드</a>
      </div>
      <div className="card mt"><h2>수집 이력 <span className="sub">{runs.length}회</span></h2>
        <div className="table-wrap"><table className="data"><thead><tr><th>수집 시각</th><th>페이지별 결과</th><th className="num">자사</th><th className="num">경쟁사</th></tr></thead>
          <tbody>{runs.map((r) => <tr key={r.id}><td>{fmt(r.finishedAt)}</td><td className="small">{r.pages.map((p) => `${p.label} ${STATUS[p.status][0]}`).join(' · ')}</td><td className="num">{r.pages.reduce((a, p) => a + p.items.filter((i) => i.side === 'own').length, 0)}</td><td className="num">{r.pages.reduce((a, p) => a + p.items.filter((i) => i.side === 'competitor').length, 0)}</td></tr>)}
            {!runs.length && <tr><td colSpan={4} className="muted small" style={{ textAlign: 'center', padding: 24 }}>수집 이력이 없습니다.</td></tr>}</tbody></table></div></div>
      <ExposureTable rows={rows} title="기간 내 노출 상품" />
    </>
  );
}

function SettingsPanel({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const empty = { id: '', label: '', url: '', pageType: '기타' as PageType, channel: '' };
  const [f, setF] = useState(empty);
  const [own, setOwn] = useState(d.keywords.own.join('\n'));
  const [comp, setComp] = useState(d.keywords.competitor.join('\n'));
  const [note, setNote] = useState('');
  const [flt, setFlt] = useState({ ...d.filter, includeText: d.filter.include.join(', '), excludeText: d.filter.exclude.join(', ') });
  async function saveFilter() {
    const split = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
    const res = await fetch('/api/exposure/keywords', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filter: { enabled: flt.enabled, strict: flt.strict, include: split(flt.includeText), exclude: split(flt.excludeText) } }) });
    const j = await res.json();
    setNote(res.ok ? `상품 유형 필터를 저장했습니다.${j.removed ? ` 기존 노출 기록에서 ${j.removed}개를 제외했습니다.` : ''} 다음 수집부터 적용됩니다.` : j.error);
    await reload();
  }
  const byChannel = useMemo(() => { const m = new Map<string, WatchTarget[]>(); for (const t of d.targets) m.set(t.channel, [...(m.get(t.channel) ?? []), t]); return [...m.entries()]; }, [d.targets]);
  async function saveTarget(t: Partial<WatchTarget> & { url: string }) {
    const res = await fetch('/api/exposure/targets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t) });
    const j = await res.json();
    setNote(res.ok ? '저장했습니다.' : j.error);
    if (res.ok) { setF(empty); await reload(); }
  }
  async function del(id: string) { await fetch(`/api/exposure/targets?id=${id}`, { method: 'DELETE' }); await reload(); }
  async function saveKw() {
    const split = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
    const res = await fetch('/api/exposure/keywords', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ own: split(own), competitor: split(comp) }) });
    setNote(res.ok ? '키워드를 저장했습니다. 다음 수집부터 적용됩니다.' : (await res.json()).error);
    await reload();
  }
  return (
    <>
      {note && <div className="sample-banner" style={{ background: 'var(--good-bg)', borderColor: '#a7f3d0', color: 'var(--good)' }}>{note}</div>}
      <div className="card"><h2><Globe size={15} />모니터링 URL {f.id ? '수정' : '등록'} <span className="sub">메인·카테고리·특가·기획전 등 공개 페이지 주소</span></h2>
        <div className="grid" style={{ gridTemplateColumns: '1.2fr 2.6fr 0.9fr 0.9fr auto', alignItems: 'end' }}>
          <div className="field"><label>페이지명</label><input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="G마켓 여행 특가" /></div>
          <div className="field"><label>URL</label><input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://..." /></div>
          <div className="field"><label>페이지 유형</label><select value={f.pageType} onChange={(e) => setF({ ...f, pageType: e.target.value as PageType })}>{PAGE_TYPES.map((p) => <option key={p}>{p}</option>)}</select></div>
          <div className="field"><label>채널 (비우면 자동)</label><input value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })} placeholder="자동" /></div>
          <div style={{ display: 'flex', gap: 6 }}><button className="btn primary" onClick={() => saveTarget({ ...f, id: f.id || undefined })} disabled={!f.url}>{f.id ? <Save size={15} /> : <Plus size={15} />}{f.id ? '수정' : '추가'}</button>{f.id && <button className="btn" onClick={() => setF(empty)}>취소</button>}</div>
        </div>
      </div>
      {byChannel.map(([ch, list]) => (
        <div key={ch} className="card mt"><h2>{ch} <span className="sub">{list.length}개 URL</span></h2>
          <div className="table-wrap"><table className="data"><thead><tr><th>사용</th><th>페이지명</th><th>유형</th><th>URL</th><th>최근 결과</th><th /></tr></thead>
            <tbody>{list.map((t) => { const lastP = d.runs.find((r) => r.pages.some((p) => p.targetId === t.id))?.pages.find((p) => p.targetId === t.id); return (
              <tr key={t.id}>
                <td><input type="checkbox" checked={t.enabled} onChange={() => saveTarget({ ...t, enabled: !t.enabled })} /></td>
                <td><b>{t.label}</b></td><td>{t.pageType}</td><td className="small"><a href={t.url} target="_blank" rel="noopener noreferrer">{t.url}</a></td>
                <td>{lastP ? <><span className={`badge ${STATUS[lastP.status][1]}`}>{STATUS[lastP.status][0]}</span> <span className="small muted">{fmt(lastP.finishedAt)}</span>{lastP.reason && <div className="small muted">{lastP.reason}</div>}</> : <span className="small muted">수집 전</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}><button className="btn sm" onClick={() => setF({ id: t.id, label: t.label, url: t.url, pageType: t.pageType, channel: t.channel })}>수정</button> <button className="btn sm" onClick={() => del(t.id)}><Trash2 size={13} /></button></td>
              </tr>); })}</tbody></table></div></div>
      ))}
      <div className="card mt"><h2>검색 키워드 <span className="sub">한 줄에 하나씩 · 상품명/브랜드에서 단어 단위로 확인하며, 2글자 키워드는 레저 관련 단어가 함께 있어야 인정</span>
        <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={saveKw}><Save size={15} />키워드 저장</button></h2>
        <div className="grid g2">
          <div className="field"><label style={{ color: OWN }}>자사 키워드</label><textarea rows={8} value={own} onChange={(e) => setOwn(e.target.value)} className="kw" /></div>
          <div className="field"><label style={{ color: COMP }}>경쟁사 키워드</label><textarea rows={8} value={comp} onChange={(e) => setComp(e.target.value)} className="kw" /></div>
        </div>
      </div>
      <div className="card mt"><h2>상품 유형 필터 <span className="sub">객실·숙박 상품은 빼고 입장권·이용권만 집계</span>
        <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={saveFilter}><Save size={15} />필터 저장</button></h2>
        <div style={{ display: 'flex', gap: 20, marginBottom: 12 }} className="small">
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={flt.enabled} onChange={(e) => setFlt({ ...flt, enabled: e.target.checked })} /><b>필터 사용</b> (제외 단어가 상품명에 있으면 빼기)</label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={flt.strict} disabled={!flt.enabled} onChange={(e) => setFlt({ ...flt, strict: e.target.checked })} /><b>엄격 모드</b> (아래 입장권 단어가 있는 상품만 인정)</label>
        </div>
        <div className="grid g2">
          <div className="field"><label>제외 단어 (객실·숙박) – 쉼표 구분</label><textarea rows={3} className="kw" value={flt.excludeText} onChange={(e) => setFlt({ ...flt, excludeText: e.target.value })} /></div>
          <div className="field"><label>입장권 단어 (엄격 모드에서 사용) – 쉼표 구분</label><textarea rows={3} className="kw" value={flt.includeText} onChange={(e) => setFlt({ ...flt, includeText: e.target.value })} /></div>
        </div>
        <p className="small muted" style={{ margin: '6px 0 0' }}>상품명만 검사하고 브랜드명(예: 소노호텔앤리조트)은 검사하지 않습니다. &apos;객실+워터파크 입장권&apos; 같은 패키지는 숙박 상품으로 보고 제외합니다. 저장하면 이미 쌓인 노출 기록에도 바로 적용됩니다.</p>
      </div>
      <div className="card mt"><h2>수집 방식 안내</h2>
        <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
          <li>[데이터 수집]을 누르면 PC에서 Chromium 브라우저가 열려 등록 URL을 차례로 방문하고, 스크롤해 공개 상품 정보를 읽습니다. 페이지 사이 3초 대기, 예약 자동 실행 없음.</li>
          <li>로그인하지 않은 새 브라우저로 열기 때문에 결과는 &apos;비로그인 기본 노출&apos; 기준입니다.</li>
          <li>차단·보안 확인 화면이 나오면 우회하지 않고 중단하며 사유를 기록합니다. 실패한 페이지의 기존 노출은 종료로 바꾸지 않습니다(판단 보류).</li>
          <li>노출 위치·순서는 공개 화면에서 확인한 값이며, 실제 광고 노출수·클릭수·전환율이 아닙니다. 이 값들은 제공되지 않으므로 만들지 않습니다.</li>
          <li>데이터는 이 PC의 <code className="env">local-data/exposure-db.json</code>, 화면 캡처는 <code className="env">local-data/shots/</code>에 저장됩니다.</li>
        </ul>
      </div>
    </>
  );
}
