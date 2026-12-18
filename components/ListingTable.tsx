'use client';
import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { CHANNELS, channelName } from '@/lib/channels';
import { discountRate, optionLabel } from '@/lib/matching';
import { dateTime, dayKey, pct, won } from '@/lib/format';
import { crossChannelKey } from '@/lib/matching';
import type { ChannelId, Listing } from '@/lib/types';
import { MatchBadge, OriginBadge, SaleLink, StatusBadge, Thumb } from './ui';

const VERIFY_LABEL: Record<string, string> = {
  page: '판매 페이지에서 가격 확인', api: '채널 공식 API', snippet: '검색 요약문 가격',
  robots_blocked: '사이트가 자동 확인 불허', no_data: '페이지에 가격 정보 없음', failed: '페이지 확인 실패',
};
const VERIFY_TIP: Record<string, string> = {
  page: '공개 상품 페이지의 구조화 데이터(JSON-LD·메타 태그)에서 판매가를 읽었습니다.',
  api: '채널 공식 API가 준 판매가입니다.',
  snippet: '블로그·카페·웹 검색 요약문에 적힌 금액입니다. 링크에서 확인이 필요합니다.',
  robots_blocked: '이 사이트의 robots.txt가 자동 조회를 허용하지 않아 페이지를 열지 않았습니다. 가격은 검색 요약문 기준입니다.',
  no_data: '페이지를 열었지만 가격 정보를 찾지 못했습니다. 가격은 검색 요약문 기준입니다.',
  failed: '페이지를 열지 못했습니다(로그인 필요·시간 초과 등). 가격은 검색 요약문 기준입니다.',
};

type Sort = 'price_asc' | 'price_desc' | 'latest' | 'channel' | 'discount';

export interface ListingTableProps {
  rows: Listing[];
  supplyPrice?: number;
  showFacility?: boolean;
  showPeriod?: boolean;
  exportTitle?: string;
  matchTabs?: boolean;
}

export default function ListingTable({ rows, supplyPrice, showFacility = true, showPeriod = true, exportTitle, matchTabs = true }: ListingTableProps) {
  const [q, setQ] = useState('');
  const [channels, setChannels] = useState<ChannelId[]>([]);
  const [minP, setMinP] = useState('');
  const [maxP, setMaxP] = useState('');
  const [opt, setOpt] = useState('');
  const [period, setPeriod] = useState('');
  const [seller, setSeller] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [tab, setTab] = useState<'all' | '확인됨' | '추정'>('all');
  const [sort, setSort] = useState<Sort>('price_asc');
  const [busy, setBusy] = useState(false);

  const optionChoices = useMemo(() => [...new Set(rows.flatMap((r) => [r.options.ticketType, r.options.ageGroup, r.options.dayType, r.options.bundle]).filter(Boolean) as string[])], [rows]);
  const presentChannels = useMemo(() => CHANNELS.filter((c) => rows.some((r) => r.channel === c.id)), [rows]);

  const dupKeys = useMemo(() => {
    const m = new Map<string, Set<ChannelId>>();
    rows.forEach((r) => { if (!r.seller) return; const k = crossChannelKey(r.facility, r.optionKey, r.seller); m.set(k, (m.get(k) ?? new Set()).add(r.channel)); });
    return new Set([...m.entries()].filter(([, s]) => s.size > 1).map(([k]) => k));
  }, [rows]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    let out = rows.filter((r) => {
      if (tab !== 'all' && r.matchType !== tab) return false;
      if (qq && !(`${r.title} ${r.facility}`.toLowerCase().includes(qq))) return false;
      if (channels.length && !channels.includes(r.channel)) return false;
      if (minP && r.price < Number(minP)) return false;
      if (maxP && r.price > Number(maxP)) return false;
      if (opt && ![r.options.ticketType, r.options.ageGroup, r.options.dayType, r.options.bundle].includes(opt)) return false;
      if (period && !(r.usagePeriod ?? '').includes(period)) return false;
      if (seller && !(r.seller ?? '').toLowerCase().includes(seller.toLowerCase())) return false;
      if (date && dayKey(r.collectedAt) !== date) return false;
      if (status && r.status !== status) return false;
      return true;
    });
    const order = CHANNELS.map((c) => c.id);
    out = [...out].sort((a, b) => {
      switch (sort) {
        case 'price_asc': return a.price - b.price;
        case 'price_desc': return b.price - a.price;
        case 'latest': return b.collectedAt.localeCompare(a.collectedAt);
        case 'channel': return order.indexOf(a.channel) - order.indexOf(b.channel) || a.price - b.price;
        case 'discount': return (discountRate(b.price, b.originalPrice) ?? -1) - (discountRate(a.price, a.originalPrice) ?? -1);
      }
    });
    return out;
  }, [rows, q, channels, minP, maxP, opt, period, seller, date, status, tab, sort]);

  // 옵션 그룹별 최저가 (같은 옵션끼리 비교)
  const minByOption = useMemo(() => {
    const m = new Map<string, number>();
    filtered.filter((r) => r.status === '판매 중').forEach((r) => { const k = `${r.facility}#${r.optionKey}`; m.set(k, Math.min(m.get(k) ?? Infinity, r.price)); });
    return m;
  }, [filtered]);

  const counts = { all: rows.length, 확인됨: rows.filter((r) => r.matchType === '확인됨').length, 추정: rows.filter((r) => r.matchType === '추정').length };

  async function exportXlsx() {
    setBusy(true);
    try {
      const res = await fetch('/api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: filtered, supplyPrice, title: exportTitle }) });
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${exportTitle ?? '판매현황'}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(a.href);
    } finally { setBusy(false); }
  }

  const toggleCh = (id: ChannelId) => setChannels((cs) => (cs.includes(id) ? cs.filter((c) => c !== id) : [...cs, id]));
  const reset = () => { setQ(''); setChannels([]); setMinP(''); setMaxP(''); setOpt(''); setPeriod(''); setSeller(''); setDate(''); setStatus(''); };

  return (
    <div>
      {matchTabs && (
        <div className="tabs">
          {(['all', '확인됨', '추정'] as const).map((t) => (
            <button key={t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>
              {t === 'all' ? '전체' : t === '확인됨' ? '확인된 노출' : '추정 유사상품'} <span className="muted">{counts[t]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="form-row" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr 1fr 1fr 1fr auto' }}>
        <div className="field"><label>상품명·시설명</label><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="검색어" /></div>
        <div className="field"><label>최저가</label><input type="number" value={minP} onChange={(e) => setMinP(e.target.value)} placeholder="0" /></div>
        <div className="field"><label>최고가</label><input type="number" value={maxP} onChange={(e) => setMaxP(e.target.value)} placeholder="제한 없음" /></div>
        <div className="field"><label>상품 옵션</label>
          <select value={opt} onChange={(e) => setOpt(e.target.value)}><option value="">전체</option>{optionChoices.map((o) => <option key={o}>{o}</option>)}</select></div>
        <div className="field"><label>이용기간</label><input value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="예: 2027.02" /></div>
        <div className="field"><label>판매자명</label><input value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="판매자" /></div>
        <div className="field"><label>수집일</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field"><label>정렬</label>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="price_asc">가격 낮은순</option><option value="price_desc">가격 높은순</option>
            <option value="latest">최신 수집순</option><option value="channel">채널순</option><option value="discount">할인율순</option>
          </select></div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn" onClick={reset}>초기화</button>
          <button className="btn primary" onClick={exportXlsx} disabled={busy || !filtered.length}><Download size={14} />엑셀</button>
        </div>
      </div>
      <div className="chips" style={{ margin: '12px 0' }}>
        <span className="small muted" style={{ alignSelf: 'center', marginRight: 4 }}>판매채널</span>
        {presentChannels.map((c) => <button key={c.id} className={`chip ${channels.includes(c.id) ? 'on' : ''}`} onClick={() => toggleCh(c.id)}>{c.name}</button>)}
        <span style={{ width: 12 }} />
        <span className="small muted" style={{ alignSelf: 'center', marginRight: 4 }}>노출 상태</span>
        {['판매 중', '판매 종료', '확인 불가'].map((s) => <button key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(status === s ? '' : s)}>{s}</button>)}
      </div>
      <div className="legend-note">
        <span><span className="badge b-min">최저가</span> 동일 옵션 내 최저가</span>
        {supplyPrice != null && <span><span className="swatch" style={{ background: '#fecaca' }} />공급가({won(supplyPrice)})보다 낮게 판매</span>}
        <span><span className="badge b-dup">중복 노출</span> 같은 판매자가 여러 채널에 동일 옵션 등록</span>
        <span className="muted">총 {filtered.length.toLocaleString()}건</span>
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>이미지</th>
              {showFacility && <th>시설명</th>}
              <th>판매채널</th><th>상품명</th><th className="num">판매가격</th><th className="num">정상가격</th><th className="num">할인율</th>
              {supplyPrice != null && <th className="num">공급가 대비</th>}
              <th>상품 옵션</th>
              {showPeriod && <th>사용기간 / 이용조건</th>}
              <th>판매자</th><th>노출 구분</th><th>상태</th><th>수집일시</th><th>판매 링크</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const dr = discountRate(r.price, r.originalPrice);
              const gap = supplyPrice != null ? r.price - supplyPrice : null;
              const below = gap != null && gap < 0 && r.status === '판매 중';
              const isMin = r.status === '판매 중' && minByOption.get(`${r.facility}#${r.optionKey}`) === r.price;
              const isDup = r.seller && dupKeys.has(crossChannelKey(r.facility, r.optionKey, r.seller));
              return (
                <tr key={r.id} className={below ? 'below' : ''}>
                  <td><Thumb src={r.imageUrl} href={r.url} alt={r.title} /></td>
                  {showFacility && <td style={{ whiteSpace: 'nowrap' }}>{r.facility}</td>}
                  <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{channelName(r.channel)}</td>
                  <td className="title-cell">
                    <a href={r.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-1)' }}>{r.title}</a>
                    <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <OriginBadge origin={r.origin} />
                      {isDup && <span className="badge b-dup">중복 노출</span>}
                    </div>
                  </td>
                  <td className="num"><b>{won(r.price)}</b>{isMin && <div><span className="badge b-min">최저가</span></div>}</td>
                  <td className="num">{r.originalPrice ? <span className="strike">{won(r.originalPrice)}</span> : <span className="muted">확인 불가</span>}</td>
                  <td className="num">{dr != null ? <span className="neg">{pct(dr)}</span> : '-'}</td>
                  {supplyPrice != null && <td className="num">{below ? <span className="badge b-low">▼ {won(-gap!)}</span> : <span className={gap! > 0 ? 'pos' : ''}>{gap! > 0 ? '+' : ''}{won(gap)}</span>}</td>}
                  <td className="small">{optionLabel(r.options)}</td>
                  {showPeriod && <td className="small">{r.usagePeriod ?? <span className="muted">-</span>}<div className="muted">{r.conditions ?? ''}</div></td>}
                  <td className="small">{r.seller ?? <span className="muted">-</span>}</td>
                  <td><MatchBadge type={r.matchType} score={r.matchScore} />{r.verification && VERIFY_LABEL[r.verification] && <div className="verify-note" title={VERIFY_TIP[r.verification]}>{VERIFY_LABEL[r.verification]}</div>}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="small" style={{ whiteSpace: 'nowrap' }}>{dateTime(r.collectedAt)}</td>
                  <td><SaleLink href={r.url} /></td>
                </tr>
              );
            })}
            {!filtered.length && <tr><td colSpan={16} className="empty">조건에 맞는 상품이 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
