'use client';
import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { dailySeries, priceChanges } from '@/lib/analysis';
import { CHANNELS, channelName } from '@/lib/channels';
import { dateOnly, won } from '@/lib/format';
import type { AllData } from '@/lib/server-data';
import type { ChannelId } from '@/lib/types';
import { HistoryChart } from '../charts';
import { OriginBadge, SampleBanner } from '../ui';

export default function HistoryView({ listings, history, liveReady }: AllData) {
  const facilities = [...new Set(listings.map((l) => l.facility))];
  const [facility, setFacility] = useState(facilities[0] ?? '');
  const [opt, setOpt] = useState('');
  const [channels, setChannels] = useState<ChannelId[]>([]);
  const [dir, setDir] = useState<'' | 'down' | 'up'>('');
  const [range, setRange] = useState(14);

  const fl = listings.filter((l) => l.facility === facility);
  const optionKeys = [...new Set(fl.map((l) => l.optionKey))];
  const ids = new Set(fl.filter((l) => !opt || l.optionKey === opt).map((l) => l.id));
  const latestTs = history.reduce((m, p) => (p.collectedAt > m ? p.collectedAt : m), '');
  const since = latestTs ? new Date(new Date(latestTs).getTime() - (range - 1) * 86400_000).toISOString().slice(0, 10) : '';
  const h = history.filter((p) => ids.has(p.listingId) && (!channels.length || channels.includes(p.channel)) && p.collectedAt.slice(0, 10) >= since);
  const series = useMemo(() => dailySeries(h), [h]);
  const shown = channels.length ? channels : series.channels.slice(0, 6);
  const lmap = new Map(listings.map((l) => [l.id, l]));
  const changes = priceChanges(h).filter((c) => !dir || (dir === 'down' ? c.diff < 0 : c.diff > 0));
  const toggle = (c: ChannelId) => setChannels((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));
  const optLabel = (k: string) => k.split('|').filter((x) => !x.endsWith('미상') && x !== '1인').join(' · ') || '옵션 미상';

  return (
    <>
      <div className="topbar"><div><h1>가격 변동 이력</h1><p>설정된 주기마다 수집된 가격을 저장하고 인상·인하 내역을 추적합니다.</p></div></div>
      <SampleBanner show={!liveReady} />
      <div className="card">
        <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
          <div className="field"><label>시설</label><select value={facility} onChange={(e) => { setFacility(e.target.value); setOpt(''); }}>{facilities.map((f) => <option key={f}>{f}</option>)}</select></div>
          <div className="field"><label>옵션 (동일 옵션 기준 비교)</label><select value={opt} onChange={(e) => setOpt(e.target.value)}><option value="">전체 옵션</option>{optionKeys.map((k) => <option key={k} value={k}>{optLabel(k)}</option>)}</select></div>
          <div className="field"><label>변동 방향</label><select value={dir} onChange={(e) => setDir(e.target.value as any)}><option value="">전체</option><option value="down">인하만</option><option value="up">인상만</option></select></div>
        </div>
        <div className="chips" style={{ marginTop: 12 }}>
          <span className="small muted" style={{ alignSelf: 'center' }}>채널</span>
          {CHANNELS.filter((c) => series.channels.includes(c.id) || channels.includes(c.id)).map((c) => <button key={c.id} className={`chip ${channels.includes(c.id) ? 'on' : ''}`} onClick={() => toggle(c.id)}>{c.name}</button>)}
        </div>
      </div>
      <div className="card mt">
        <h2>일자별 최저가 추이 <span className="sub">{channels.length ? '선택 채널' : '상위 6개 채널'} · 채널별 하루 최저가</span>
          <span className="seg">{[7, 14, 30].map((d) => <button key={d} className={range === d ? 'on' : ''} onClick={() => setRange(d)}>{d}일</button>)}</span></h2>
        {series.data.length ? <HistoryChart data={series.data} channels={shown} height={340} /> : <div className="empty">이력이 없습니다.</div>}
      </div>
      <div className="grid g2 mt">
        <div className="card">
          <h2>가격 변동 내역 <span className="sub">{changes.length}건</span></h2>
          <div className="table-wrap" style={{ maxHeight: 460 }}>
            <table className="data">
              <thead><tr><th>날짜</th><th>채널</th><th>상품</th><th className="num">이전가</th><th className="num">변경가</th><th className="num">변동</th></tr></thead>
              <tbody>{changes.map((c, i) => { const l = lmap.get(c.listingId); return (
                <tr key={i}><td className="small">{dateOnly(c.collectedAt)}</td><td className="small">{channelName(c.channel)}</td>
                  <td className="small title-cell">{l?.title}{l && <> <OriginBadge origin={l.origin} /></>}</td>
                  <td className="num">{won(c.prev)}</td><td className="num"><b>{won(c.price)}</b></td>
                  <td className="num">{c.diff < 0 ? <span className="neg"><ArrowDownRight size={12} />{won(-c.diff)}</span> : <span className="pos"><ArrowUpRight size={12} />{won(c.diff)}</span>}</td></tr>); })}</tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <h2>일자별 가격표 <span className="sub">채널별 하루 최저가</span></h2>
          <div className="table-wrap" style={{ maxHeight: 460 }}>
            <table className="data">
              <thead><tr><th>날짜</th>{shown.map((c) => <th key={c} className="num">{channelName(c)}</th>)}</tr></thead>
              <tbody>{[...series.data].reverse().map((row) => (
                <tr key={String(row.date)}><td className="small">{dateOnly(String(row.date))}</td>{shown.map((c) => <td key={c} className="num">{won(row[c] as number)}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
