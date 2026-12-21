'use client';
/**
 * 판매 실적 (내부 데일리 판매 파일) + 노출 수집 결과 연계
 * - 숫자는 사용자가 올린 파일 값 그대로입니다. 노출수·클릭수·전환율은 파일·채널에서 제공되지 않아 표시하지 않습니다.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileUp, Loader2, Trash2 } from 'lucide-react';
import type { ExposureDay, SalesDb } from '@/lib/sales/types';

const TY = '#1e61f0';
const LY = '#9aa3ae';
type Resp = { local: boolean; sales: SalesDb | null; exposureDays: ExposureDay[]; shared?: boolean; locked?: boolean; passwordSet?: boolean; hasSales?: boolean; syncedAt?: string | null };

/** 판매 파일의 채널·일정 이름 → 노출 모니터링 채널 이름 */
const CH_MAP: Record<string, string[]> = {
  지마켓: ['G마켓'], G마켓: ['G마켓'], 옥션: ['옥션'], 네이버: ['네이버쇼핑'], 롯데온: ['롯데ON'], 롯데ON: ['롯데ON'],
  쿠팡: ['쿠팡'], '11번가': ['11번가'], 야놀자: ['야놀자'], NOL: ['인터파크(NOL)', '야놀자'], 인터파크: ['인터파크(NOL)'],
  SSG: ['SSG'], 카카오: ['카카오톡 쇼핑'], 여기어때: ['여기어때'],
};
const channelsFor = (schedule: string): string[] | 'all' | null => {
  if (!schedule || /미판매|일정없음/.test(schedule)) return null;
  if (/전채널/.test(schedule)) return 'all';
  const hit = Object.keys(CH_MAP).filter((k) => schedule.includes(k));
  return hit.length ? [...new Set(hit.flatMap((k) => CH_MAP[k]))] : null;
};

const n0 = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const M = (v: number | null | undefined) => (v == null ? '—' : v !== 0 && Math.abs(v) < 1e7 ? n1.format(v / 1e6) : n0.format(v / 1e6));
const N = (v: number | null | undefined) => (v == null ? '—' : n0.format(v));
const ch = (a: number, b: number) => (b ? a / b - 1 : null);
const pct = (v: number | null) => (v == null || !isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${n1.format(Math.abs(v * 100))}%`);
const cls = (v: number | null) => (v == null ? '' : v > 0 ? 'pos' : v < 0 ? 'neg' : '');
const md = (s: string) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;

export default function SalesSection() {
  const [d, setD] = useState<Resp | null>(null);
  const [fac, setFac] = useState<string>('전체');
  const [view, setView] = useState<'cum' | 'day'>('cum');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: 'ok' | 'err'; s: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pw, setPw] = useState('');
  const load = useCallback(async () => {
    const saved = typeof window !== 'undefined' ? sessionStorage.getItem('teamPw') ?? '' : '';
    setD(await (await fetch('/api/sales', { cache: 'no-store', headers: saved ? { 'x-team-password': saved } : {} })).json());
  }, []);
  async function unlock() {
    sessionStorage.setItem('teamPw', pw);
    const j: Resp = await (await fetch('/api/sales', { cache: 'no-store', headers: { 'x-team-password': pw } })).json();
    if (j.locked) { setMsg({ t: 'err', s: '팀 비밀번호가 맞지 않습니다.' }); sessionStorage.removeItem('teamPw'); } else { setMsg(null); setD(j); }
  }
  useEffect(() => { load(); }, [load]);

  async function upload(f: File) {
    setBusy(true); setMsg(null);
    try {
      const fd = new FormData(); fd.append('file', f);
      const j = await (await fetch('/api/sales', { method: 'POST', body: fd })).json();
      if (j.error) setMsg({ t: 'err', s: j.error });
      else setMsg({ t: 'ok', s: `반영 완료: ${j.found.join(', ')} · 일별 ${j.daily}행, 채널별 ${j.channels}행${j.kept.channels ? ' (채널별 표가 없어 기존 값 유지)' : ''}${j.kept.daily ? ' (일별 표가 없어 기존 값 유지)' : ''}` });
      await load();
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }
  async function clear() {
    if (!confirm('저장된 판매 데이터를 지울까요? (노출 데이터는 그대로 남습니다)')) return;
    await fetch('/api/sales', { method: 'DELETE' }); setMsg(null); await load();
  }

  const s = d?.sales;
  const calc = useMemo(() => (s ? compute(s, fac, d!.exposureDays) : null), [s, fac, d]);

  const header = (
    <h2>판매 실적 · 노출 연계 <span className="sub">금액 백만원, VAT 제외</span>
      {d?.local && <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
        <input ref={fileRef} type="file" accept=".xlsx,.csv,.json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <button className="btn primary" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? <Loader2 size={14} className="spin" /> : <FileUp size={14} />}데일리 파일 올리기</button>
        <a className="btn" href="/api/sales/template"><Download size={14} />양식</a>
        {s && <a className="btn" href="/api/sales/template?filled=1"><Download size={14} />현재 데이터</a>}
        {s && <button className="btn" onClick={clear} title="판매 데이터 지우기"><Trash2 size={14} /></button>}
      </span>}
    </h2>
  );

  if (!d) return <div className="card mt">{header}<p className="small muted">불러오는 중…</p></div>;
  if (!d.local && !d.hasSales) return <div className="card mt">{header}<p className="small muted">아직 PC 버전에서 공유한 판매 실적이 없습니다. 판매 파일은 PC 버전에서 올리면 웹으로 함께 전송됩니다.</p></div>;
  if (!d.local && d.locked) return (
    <div className="card mt">{header}
      {msg && <div className="sample-banner">{msg.s}</div>}
      {d.passwordSet ? <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span className="small muted">내부 매출 자료라 팀 비밀번호가 필요합니다.</span>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && unlock()} placeholder="팀 비밀번호" style={{ height: 32, border: '1px solid var(--line)', borderRadius: 7, padding: '0 10px' }} />
        <button className="btn primary" onClick={unlock}>보기</button>
      </div> : <p className="small muted" style={{ margin: 0 }}>웹 버전에 팀 비밀번호(TEAM_PASSWORD)가 설정되지 않아 판매 실적은 웹에서 열 수 없습니다.</p>}
    </div>
  );
  if (!s || !calc) return (
    <div className="card mt">{header}
      {msg && <div className="sample-banner" style={msg.t === 'ok' ? okStyle : undefined}>{msg.s}</div>}
      <p className="small muted" style={{ margin: 0 }}>아직 올린 판매 파일이 없습니다. 매일 받는 「동계 온라인영업 데일리 판매 현황」 엑셀을 그대로 올리면 ([일별 실적 현황]·[채널별] 시트를 자동으로 읽음), 이 아래에 금년·전년 매출 비교와 판매 일정별 노출 수집 결과가 함께 표시됩니다. 파일은 이 PC의 local-data 폴더에만 저장됩니다.</p>
    </div>
  );

  const c = calc;
  return (
    <div className="card mt">
      {header}
      {msg && <div className="sample-banner" style={msg.t === 'ok' ? okStyle : undefined}>{msg.s}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <span className="small muted">{s.title} · 실적 기준일 {c.asof ? md(c.asof) : '없음'} · 시즌 동기간 {md(c.start)}~{c.asof ? md(c.asof) : '-'}({c.days}일) · 출처 {s.source}{s.importedAt ? ` · 반영 ${new Date(s.importedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}</span>
        <div className="seg">{['전체', ...s.facilities].map((f) => <button key={f} className={fac === f ? 'on' : ''} onClick={() => setFac(f)}>{f}</button>)}</div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
        {c.kpis.map((k, i) => (
          <div key={k.label} className={`stat ${i === 0 ? 'accent' : ''}`}>
            <div className="label">{k.label}</div>
            <div className="value">{k.value}<span className="small muted" style={{ fontWeight: 400, marginLeft: 3 }}>{k.unit}</span></div>
            <div className="hint">{k.ly} · <span className={cls(k.change)}>전년 대비 {pct(k.change)}</span></div>
          </div>
        ))}
      </div>

      <div className="grid mt" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1.3fr)', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
            <b style={{ fontSize: 13 }}>{view === 'cum' ? '시즌 누적 매출' : '일별 매출'} · 금년과 전년 같은 날짜 (백만원)</b>
            <div className="seg"><button className={view === 'cum' ? 'on' : ''} onClick={() => setView('cum')}>누적</button><button className={view === 'day' ? 'on' : ''} onClick={() => setView('day')}>일별</button></div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={c.series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#eef1f6" />
              <XAxis dataKey="label" fontSize={12} interval="preserveStartEnd" minTickGap={28} tickLine={false} />
              <YAxis fontSize={12} width={56} tickFormatter={(v) => n0.format(v)} axisLine={false} tickLine={false} />
              <Tooltip content={<SalesTip view={view} />} />
              <Legend />
              {c.asof && <ReferenceLine x={md(c.asof)} stroke="#98a2b3" strokeDasharray="3 4" label={{ value: '실적 기준일', fontSize: 11, fill: '#667085', position: 'insideTopLeft' }} />}
              <Line type="monotone" dataKey={view === 'cum' ? 'cumLy' : 'ly'} name="전년" stroke={LY} strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey={view === 'cum' ? 'cumTy' : 'ty'} name="금년" stroke={TY} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div>
          <b style={{ fontSize: 13 }}>판매 일정별 매출 · 같은 기간 자사 노출</b>
          <div className="table-wrap mt" style={{ maxHeight: 290 }}><table className="data">
            <thead><tr><th>기간</th><th>판매 일정</th><th className="num">매출</th><th className="num">전년비</th><th>노출 수집 결과</th></tr></thead>
            <tbody>{c.events.map((e) => (
              <tr key={e.from}><td style={nw}>{md(e.from)}{e.to !== e.from ? `~${md(e.to)}` : ''}</td><td style={nw}><b>{e.ev}</b></td><td className="num">{M(e.t)}</td><td className={`num ${cls(ch(e.t, e.l))}`}>{pct(ch(e.t, e.l))}</td><td className="small">{e.exposure}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
      </div>

      <div className="grid g2 mt">
        <div>
          <b style={{ fontSize: 13 }}>시설별 (시즌 동기간)</b>
          <div className="table-wrap mt"><table className="data">
            <thead><tr><th>시설</th><th className="num">매출 금년</th><th className="num">전년</th><th className="num">증감</th><th className="num">수량 금년</th><th className="num">증감</th><th className="num">객단가</th><th className="num">비중</th></tr></thead>
            <tbody>{c.facRows.map((r) => (
              <tr key={r.f} style={{ cursor: 'pointer', background: fac === r.f ? 'var(--soft)' : undefined }} onClick={() => setFac(fac === r.f ? '전체' : r.f)}>
                <td style={nw}><b>{r.f}</b></td><td className="num">{M(r.rt)}</td><td className="num">{M(r.rl)}</td><td className={`num ${cls(ch(r.rt, r.rl))}`}>{pct(ch(r.rt, r.rl))}</td>
                <td className="num">{N(r.qt)}</td><td className={`num ${cls(ch(r.qt, r.ql))}`}>{pct(ch(r.qt, r.ql))}</td><td className="num">{N(r.qt ? r.rt / r.qt : null)}</td><td className="num">{c.total.rt ? `${n0.format((r.rt / c.total.rt) * 100)}%` : '—'}</td>
              </tr>
            ))}
              <tr><td><b>합계</b></td><td className="num"><b>{M(c.total.rt)}</b></td><td className="num">{M(c.total.rl)}</td><td className={`num ${cls(ch(c.total.rt, c.total.rl))}`}>{pct(ch(c.total.rt, c.total.rl))}</td><td className="num">{N(c.total.qt)}</td><td className={`num ${cls(ch(c.total.qt, c.total.ql))}`}>{pct(ch(c.total.qt, c.total.ql))}</td><td className="num">{N(c.total.qt ? c.total.rt / c.total.qt : null)}</td><td className="num">100%</td></tr>
            </tbody>
          </table></div>
          <p className="small muted">행을 누르면 위 숫자와 추이가 그 시설로 바뀝니다.</p>
        </div>
        <div>
          <b style={{ fontSize: 13 }}>채널별 · {fac}</b>
          {c.chRows.length ? <div className="table-wrap mt"><table className="data">
            <thead><tr><th>채널</th><th className="num">마감월 {c.doneLabel} 금년</th><th className="num">전년</th><th className="num">증감</th><th className="num">{c.curM}월 금년(~{c.asof ? +c.asof.slice(8) : '-'}일)</th><th className="num">전년 월 전체</th><th className="num">시즌 비중</th></tr></thead>
            <tbody>{c.chRows.map((o) => (
              <tr key={o.c}><td style={nw}><b>{o.c}</b></td><td className="num">{M(o.dt)}</td><td className="num">{M(o.dl)}</td><td className={`num ${cls(ch(o.dt, o.dl))}`}>{pct(ch(o.dt, o.dl))}</td><td className="num">{M(o.ct)}</td><td className="num">{M(o.cl)}</td><td className="num">{c.chTotal ? `${n0.format((o.st / c.chTotal) * 100)}%` : '—'}</td></tr>
            ))}</tbody>
          </table></div> : <p className="small muted">파일에 채널별 월매출 표가 없습니다.</p>}
          <p className="small muted">채널별 실적은 월 단위라 증감은 마감된 달끼리 비교합니다. 이번 달은 금년이 기준일까지, 전년이 월 전체라 증감을 내지 않습니다.</p>
        </div>
      </div>

      <div className="mt">
        <b style={{ fontSize: 13 }}>노출 수집일의 판매 실적</b> <span className="small muted">노출 모니터링에서 수집한 날짜만 표시 · 같은 날 판매 파일 값과 나란히 비교</span>
        {c.linkRows.length ? <div className="table-wrap mt"><table className="data">
          <thead><tr><th>날짜</th><th>판매 일정</th><th className="num">매출 금년</th><th className="num">전년 같은 날</th><th className="num">전년비</th><th className="num">자사 노출 상품</th><th className="num">경쟁사 노출 상품</th><th>일정 채널 노출</th></tr></thead>
          <tbody>{c.linkRows.map((r) => (
            <tr key={r.date}><td>{md(r.date)} ({r.weekday})</td><td>{r.schedule || '—'}</td><td className="num">{M(r.t)}</td><td className="num">{M(r.l)}</td><td className={`num ${cls(r.t == null ? null : ch(r.t, r.l))}`}>{r.t == null ? '—' : pct(ch(r.t, r.l))}</td><td className="num">{r.own}</td><td className="num">{r.comp}</td><td className="small">{r.schedChannel}</td></tr>
          ))}</tbody>
        </table></div> : <p className="small muted">판매 파일 기간 안에 노출 수집 기록이 아직 없습니다. 위쪽 [데이터 수집]을 실행한 날부터 이 표가 채워집니다.</p>}
      </div>

      <p className="small muted" style={{ marginBottom: 0 }}>
        매출·수량은 올린 파일 값 그대로이며 {s.note ? `${s.note}. ` : ''}노출수·클릭수·전환율은 채널에서 제공받지 않아 계산하지 않습니다. 노출과 매출을 나란히 놓은 것은 같은 날짜의 사실 비교이며, 노출이 매출을 만들었다는 뜻은 아닙니다. {d.local ? '판매 데이터는 이 PC의 local-data 폴더에 저장되고, 웹 공유를 켠 경우 팀 비밀번호로 보호된 웹 화면에도 전송됩니다.' : `PC 버전에서 ${d.syncedAt ? new Date(d.syncedAt).toLocaleString('ko-KR') : ''}에 보낸 데이터입니다.`}
      </p>
    </div>
  );
}

const nw = { whiteSpace: 'nowrap' } as const;
const okStyle = { background: 'var(--good-bg)', borderColor: '#a7f3d0', color: 'var(--good)' };

function SalesTip({ active, payload, view }: { active?: boolean; payload?: { payload: Pt }[]; view: 'cum' | 'day' }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const t = view === 'cum' ? p.cumTy : p.ty; const l = view === 'cum' ? p.cumLy : p.ly;
  return (
    <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', fontSize: 12.5, boxShadow: '0 4px 14px rgba(0,0,0,.08)' }}>
      <b>{p.date} ({p.weekday})</b>
      {p.schedule && <div>판매 일정 {p.schedule}</div>}
      <div>금년 {t == null ? '—' : n1.format(t)}백만원</div>
      <div style={{ color: 'var(--ink-3)' }}>전년 {n1.format(l)}백만원 · {p.lyDate}</div>
    </div>
  );
}

type Pt = { date: string; label: string; weekday: string; schedule: string; lyDate: string; ty: number | null; ly: number; cumTy: number | null; cumLy: number };

function compute(s: SalesDb, fac: string, exp: ExposureDay[]) {
  const rows = s.daily.filter((r) => fac === '전체' || r.facility === fac);
  let asof = '';
  for (const r of s.daily) if ((r.revTy != null || r.qtyTy != null) && r.date > asof) asof = r.date;
  const start = s.daily.reduce((m, r) => (r.date < m ? r.date : m), s.daily[0]?.date ?? '');
  const days = asof ? Math.round((Date.parse(asof) - Date.parse(start)) / 864e5) + 1 : 0;
  const f7 = asof ? new Date(Date.parse(asof) - 6 * 864e5).toISOString().slice(0, 10) : '';

  const agg = (rs: typeof rows) => {
    const a = { rt: 0, rl: 0, qt: 0, ql: 0, r7t: 0, r7l: 0 };
    for (const r of rs) {
      if (!asof || r.date > asof) continue;
      a.rt += r.revTy ?? 0; a.rl += r.revLy ?? 0; a.qt += r.qtyTy ?? 0; a.ql += r.qtyLy ?? 0;
      if (r.date >= f7) { a.r7t += r.revTy ?? 0; a.r7l += r.revLy ?? 0; }
    }
    return a;
  };
  const a = agg(rows);
  const at = a.qt ? a.rt / a.qt : null; const al = a.ql ? a.rl / a.ql : null;
  const kpis = [
    { label: '매출 · 시즌 동기간', value: M(a.rt), unit: '백만원', ly: `전년 ${M(a.rl)}`, change: ch(a.rt, a.rl) },
    { label: '판매 수량', value: N(a.qt), unit: '매', ly: `전년 ${N(a.ql)}`, change: ch(a.qt, a.ql) },
    { label: '객단가 · 매출 ÷ 수량', value: N(at), unit: '원', ly: `전년 ${N(al)}`, change: at && al ? at / al - 1 : null },
    { label: asof ? `최근 7일 매출 · ${md(f7)}~${md(asof)}` : '최근 7일 매출', value: M(a.r7t), unit: '백만원', ly: `전년 같은 날 ${M(a.r7l)}`, change: ch(a.r7t, a.r7l) },
  ];

  // 날짜별 시리즈
  const by = new Map<string, { date: string; weekday: string; schedule: string; lyDate: string; t: number | null; l: number }>();
  for (const r of rows) {
    const o = by.get(r.date) ?? { date: r.date, weekday: r.weekday, schedule: r.schedule, lyDate: r.lyDate, t: null, l: 0 };
    if (asof && r.date <= asof) o.t = (o.t ?? 0) + (r.revTy ?? 0);
    o.l += r.revLy ?? 0; if (!o.schedule && r.schedule) o.schedule = r.schedule;
    by.set(r.date, o);
  }
  const ds = [...by.values()].sort((x, y) => (x.date < y.date ? -1 : 1));
  let ct = 0; let cl = 0;
  const series: Pt[] = ds.map((o) => {
    cl += o.l; if (o.t != null) ct += o.t;
    return { date: o.date, label: md(o.date), weekday: o.weekday, schedule: o.schedule, lyDate: o.lyDate, ty: o.t == null ? null : o.t / 1e6, ly: o.l / 1e6, cumTy: o.t == null ? null : ct / 1e6, cumLy: cl / 1e6 };
  });

  // 노출 집계 조회
  const expOn = (date: string, chans: string[] | 'all') => exp.filter((e) => e.date === date && (chans === 'all' || chans.includes(e.channel)));
  const expText = (from: string, to: string, schedule: string) => {
    const chans = channelsFor(schedule);
    if (!chans) return '—';
    const hits = exp.filter((e) => e.date >= from && e.date <= to && (chans === 'all' || chans.includes(e.channel)));
    const name = chans === 'all' ? '전 채널' : chans.join('·');
    if (!hits.length) return `${name}: 이 기간 수집 기록 없음`;
    const dates = new Set(hits.map((h) => h.date));
    const best = Math.max(...[...dates].map((dt) => hits.filter((h) => h.date === dt).reduce((x, h) => x + h.ownItems, 0)));
    return `${name}: ${dates.size}일 수집, 하루 최대 자사 ${best}개 노출`;
  };

  // 판매 일정 구간
  const events: { ev: string; from: string; to: string; t: number; l: number; exposure: string }[] = [];
  for (const o of ds) {
    if (!asof || o.date > asof) break;
    const ev = o.schedule || '일정 없음';
    const last = events[events.length - 1];
    if (last && last.ev === ev) { last.to = o.date; last.t += o.t ?? 0; last.l += o.l; }
    else events.push({ ev, from: o.date, to: o.date, t: o.t ?? 0, l: o.l, exposure: '' });
  }
  for (const e of events) e.exposure = expText(e.from, e.to, e.ev);
  events.reverse();

  // 시설별
  const facRows = s.facilities.map((f) => ({ f, ...agg(s.daily.filter((r) => r.facility === f)) }));
  const total = agg(s.daily);

  // 채널별 (마감월 비교)
  const cur = asof ? asof.slice(0, 7) : '';
  const curM = cur ? +cur.slice(5) : 0;
  const months = [...new Set(s.channels.filter((x) => x.season === 'ty' && x.month < cur).map((x) => x.month))].sort();
  const doneLabel = months.length ? (months.length === 1 ? `${+months[0].slice(5)}월` : `${+months[0].slice(5)}~${+months[months.length - 1].slice(5)}월`) : '-';
  const cm = new Map<string, { c: string; dt: number; dl: number; ct: number; cl: number; st: number }>();
  for (const x of s.channels) {
    if (fac !== '전체' && x.facility !== fac) continue;
    const o = cm.get(x.channel) ?? { c: x.channel, dt: 0, dl: 0, ct: 0, cl: 0, st: 0 };
    if (x.season === 'ty') { if (x.month < cur) o.dt += x.revenue; if (x.month === cur) o.ct += x.revenue; if (x.month <= cur) o.st += x.revenue; }
    else { const tm = `${+x.month.slice(0, 4) + 1}${x.month.slice(4)}`; if (tm < cur) o.dl += x.revenue; if (tm === cur) o.cl += x.revenue; }
    cm.set(x.channel, o);
  }
  const chRows = [...cm.values()].filter((o) => o.dt || o.dl || o.ct || o.cl).sort((x, y) => y.st - x.st || y.dl - x.dl);
  const chTotal = chRows.reduce((x, o) => x + o.st, 0);

  // 노출 수집일 × 판매
  const expDates = [...new Set(exp.map((e) => e.date))].filter((dt) => by.has(dt)).sort().reverse();
  const linkRows = expDates.map((dt) => {
    const o = by.get(dt)!;
    const all = expOn(dt, 'all');
    const chans = channelsFor(o.schedule);
    const sc = chans && chans !== 'all' ? expOn(dt, chans) : null;
    return {
      date: dt, weekday: o.weekday, schedule: o.schedule, t: o.t, l: o.l,
      own: all.reduce((x, e) => x + e.ownItems, 0), comp: all.reduce((x, e) => x + e.compItems, 0),
      schedChannel: !chans ? '—' : chans === 'all' ? '전 채널 행사' : sc && sc.length ? `${chans.join('·')} 자사 ${sc.reduce((x, e) => x + e.ownItems, 0)}개` : `${chans.join('·')} 수집 안 함`,
    };
  });

  return { asof, start, days, kpis, series, events, facRows, total, chRows, chTotal, doneLabel, curM, linkRows };
}
