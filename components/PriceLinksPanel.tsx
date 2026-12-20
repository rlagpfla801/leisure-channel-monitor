'use client';
/** 사이트별 가격 확인 링크 – 등록한 링크를 브라우저로 열어 화면에 노출된 판매가를 읽어 옵니다 (PC 전용) */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { PRICE_CHANNELS, type PriceLink, type PriceResult, type PriceRun } from '@/lib/pricewatch/types';

const STATUS: Record<PriceResult['status'], [string, string]> = {
  success: ['가격 확인', 'b-on'], no_match: ['시설 상품 없음', 'b-pending'], no_price: ['가격 미확인', 'b-pending'],
  filtered: ['유형 필터 제외', 'b-pending'], blocked: ['접근 제한', 'b-off'], failed: ['수집 실패', 'b-off'],
};
const won = (n: number | null | undefined) => (n == null ? '-' : `${n.toLocaleString('ko-KR')}원`);
const fmt = (s?: string) => (s ? new Date(s).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');

export default function PriceLinksPanel({ facilities }: { facilities: string[] }) {
  const [links, setLinks] = useState<PriceLink[]>([]);
  const [runs, setRuns] = useState<PriceRun[]>([]);
  const [form, setForm] = useState({ channel: '야놀자', facility: '', label: '', url: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: 'ok' | 'err'; s: string } | null>(null);
  const load = useCallback(async () => { const j = await (await fetch('/api/price-links', { cache: 'no-store' })).json(); setLinks(j.links); setRuns(j.runs); }, []);
  useEffect(() => { load(); }, [load]);

  const latest = useMemo(() => { const m = new Map<string, PriceResult>(); for (const r of runs) for (const x of r.results) if (!m.has(x.linkId)) m.set(x.linkId, x); return m; }, [runs]);
  const byChannel = useMemo(() => {
    const order = [...PRICE_CHANNELS, ...new Set(links.map((l) => l.channel).filter((c) => !(PRICE_CHANNELS as readonly string[]).includes(c)))];
    return order.map((c) => ({ c, rows: links.filter((l) => l.channel === c) }));
  }, [links]);

  async function add() {
    setMsg(null);
    const res = await fetch('/api/price-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    const j = await res.json();
    if (!res.ok) { setMsg({ t: 'err', s: j.error }); return; }
    setLinks(j.links); setForm({ ...form, label: '', url: '' });
  }
  async function patch(l: PriceLink, p: Partial<PriceLink>) {
    const j = await (await fetch('/api/price-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...l, ...p }) })).json();
    if (j.links) setLinks(j.links);
  }
  async function remove(id: string) {
    if (!confirm('이 링크를 삭제할까요? (지난 가격 이력은 화면에서 빠집니다)')) return;
    const j = await (await fetch(`/api/price-links?id=${encodeURIComponent(id)}`, { method: 'DELETE' })).json();
    setLinks(j.links);
  }
  async function collect(linkIds?: string[]) {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/price-links/collect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(linkIds ? { linkIds } : {}) });
      const j = await res.json();
      if (!res.ok) setMsg({ t: 'err', s: j.error });
      else {
        const rs = (j.run as PriceRun).results;
        const ok = rs.filter((r) => r.status === 'success').length;
        setMsg({ t: ok ? 'ok' : 'err', s: `가격 수집 완료: 링크 ${rs.length}개 중 가격 확인 ${ok}개 · 상품 ${rs.reduce((a, r) => a + r.items.length, 0)}개. 대시보드·경쟁시설·우리 시설·가격 변동 이력에 반영됐습니다.` });
      }
      await load();
    } finally { setBusy(false); }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h2>사이트별 가격 확인 링크 <span className="sub">등록한 링크를 브라우저로 열어 화면에 노출된 판매가를 읽어 옵니다 · 비로그인 기준 · API 미사용</span>
        <button className="btn primary" style={{ marginLeft: 'auto' }} onClick={() => collect()} disabled={busy || !links.some((l) => l.enabled)}>
          {busy ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}{busy ? '가격 수집 중… (브라우저 창을 닫지 마세요)' : '가격 수집'}
        </button>
      </h2>
      {msg && <div className="sample-banner" style={msg.t === 'ok' ? { background: 'var(--good-bg)', borderColor: '#a7f3d0', color: 'var(--good)' } : undefined}>{msg.s}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '150px 220px 200px minmax(0,1fr) auto', gap: 8, alignItems: 'end', marginBottom: 12 }}>
        <div className="field"><label>채널</label>
          <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>{PRICE_CHANNELS.map((c) => <option key={c}>{c}</option>)}<option value="">기타 (링크로 자동 판별)</option></select></div>
        <div className="field"><label>시설</label>
          <input list="pl-fac" value={form.facility} placeholder="예: 비발디파크 오션월드" onChange={(e) => setForm({ ...form, facility: e.target.value })} />
          <datalist id="pl-fac">{facilities.map((f) => <option key={f} value={f} />)}</datalist></div>
        <div className="field"><label>메모 (선택)</label><input value={form.label} placeholder="예: 종일권 상세 / 검색결과" onChange={(e) => setForm({ ...form, label: e.target.value })} /></div>
        <div className="field"><label>링크</label><input value={form.url} placeholder="상품 상세 또는 검색결과·특가 페이지 링크" onChange={(e) => setForm({ ...form, url: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} /></div>
        <button className="btn" onClick={add}><Plus size={14} />추가</button>
      </div>

      <div className="table-wrap"><table className="data">
        <thead><tr><th>채널</th><th>시설</th><th>메모 · 링크</th><th>최근 결과</th><th className="num">판매가</th><th className="num">정가 · 할인</th><th>가격 근거</th><th>캡처</th><th /></tr></thead>
        <tbody>
          {byChannel.map(({ c, rows }) => rows.length ? rows.map((l, i) => {
            const r = latest.get(l.id);
            const first = r?.items[0];
            return (
              <tr key={l.id} style={{ opacity: l.enabled ? 1 : 0.5 }}>
                <td className="small" style={{ whiteSpace: 'nowrap' }}>{i === 0 ? <b>{c}</b> : ''}</td>
                <td className="small" style={{ whiteSpace: 'nowrap' }}>{l.facility}</td>
                <td className="small title-cell">{l.label && <div>{l.label}</div>}<a href={l.url} target="_blank" rel="noreferrer" className="muted">{l.url.length > 70 ? l.url.slice(0, 70) + '…' : l.url}</a></td>
                <td className="small" style={{ whiteSpace: 'nowrap' }}>{r ? <><span className={`badge ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span><div className="muted">{fmt(r.finishedAt)}</div></> : <span className="muted">수집 전</span>}</td>
                <td className="num">{first ? <><b>{won(r!.pageKind === 'list' ? Math.min(...r!.items.map((x) => x.price)) : first.price)}</b>{r!.items.length > 1 && <div className="small muted">목록 {r!.items.length}개 중 최저</div>}</> : '-'}</td>
                <td className="num small">{first?.originalPrice ? <>{won(first.originalPrice)}<div className="neg">{first.discountRate}%</div></> : '-'}</td>
                <td className="small">{r ? (r.status === 'success' ? first?.basis : r.reason) : ''}</td>
                <td>{r?.screenshot ? <a className="btn sm" href={`/api/exposure/shot/${encodeURIComponent(r.screenshot)}`} target="_blank" rel="noreferrer"><Camera size={13} /></a> : ''}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn sm" onClick={() => collect([l.id])} disabled={busy || !l.enabled} title="이 링크만 수집"><RefreshCw size={13} /></button>{' '}
                  <button className="btn sm" onClick={() => patch(l, { enabled: !l.enabled })}>{l.enabled ? '끄기' : '켜기'}</button>{' '}
                  <button className="btn sm" onClick={() => remove(l.id)} title="삭제"><Trash2 size={13} /></button>
                </td>
              </tr>
            );
          }) : (PRICE_CHANNELS as readonly string[]).includes(c) ? (
            <tr key={c}><td className="small"><b>{c}</b></td><td colSpan={8} className="small muted">아직 등록한 링크가 없습니다.</td></tr>
          ) : null)}
        </tbody>
      </table></div>
      <p className="small muted" style={{ marginBottom: 0 }}>
        가격은 ① 페이지 구조화 정보 ② 메타 정보 ③ 화면에 크게 보이는 가격 순으로 찾고, 검색결과·특가 페이지는 상품명에 시설명이 들어간 상품만 남깁니다(객실 등은 노출 모니터링의 상품 유형 필터로 제외).
        회원가·쿠폰가·카드 할인가는 반영되지 않으며, 날짜·옵션을 골라야 가격이 정해지는 상품은 첫 화면의 최저가(~부터)가 잡힙니다. 접근 제한 화면이 나오면 우회하지 않고 사유만 남기며, 가격을 못 찾으면 값을 만들지 않습니다.
      </p>
    </div>
  );
}
