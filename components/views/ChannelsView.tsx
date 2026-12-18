'use client';
import { useState } from 'react';
import { byChannel } from '@/lib/analysis';
import { CHANNELS, METHOD_LABEL } from '@/lib/channels';
import { won } from '@/lib/format';
import type { AllData } from '@/lib/server-data';
import type { ChannelId } from '@/lib/types';
import ListingTable from '../ListingTable';
import { PairBarChart } from '../charts';
import { SampleBanner } from '../ui';

export default function ChannelsView({ listings, statuses, settings, liveReady }: AllData) {
  const [sel, setSel] = useState<ChannelId | ''>('');
  const own = new Set(settings.facilities);
  const summary = new Map(byChannel(listings).map((s) => [s.channel, s]));
  const rows = CHANNELS.map((c) => {
    const ls = listings.filter((l) => l.channel === c.id);
    const s = summary.get(c.id);
    const st = statuses.find((x) => x.channel === c.id)!;
    return {
      c, st, s, total: ls.length,
      own: ls.filter((l) => own.has(l.facility)).length,
      comp: ls.filter((l) => !own.has(l.facility)).length,
      facilities: new Set(ls.map((l) => l.facility)).size,
      ended: ls.filter((l) => l.status !== '판매 중').length,
    };
  });
  const chart = rows.filter((r) => r.total).map((r) => ({ name: r.c.name, own: r.own, comp: r.comp }));

  return (
    <>
      <div className="topbar"><div><h1>판매채널별 분석</h1><p>채널별 수집 방식·노출 상품 수·가격 수준을 비교합니다.</p></div></div>
      <SampleBanner show={!liveReady} />
      <div className="card">
        <h2>채널별 노출 상품 수 <span className="sub">우리 시설 vs 경쟁시설</span></h2>
        <PairBarChart data={chart} a={{ key: 'own', name: '비발디파크' }} b={{ key: 'comp', name: '경쟁시설' }} fmt={(v) => `${v}건`} height={260} />
      </div>
      <div className="card mt">
        <h2>채널 현황표 <span className="sub">행을 클릭하면 해당 채널 상품 목록을 아래에 표시</span></h2>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>채널</th><th>유형</th><th>수집 방식</th><th>수집 상태</th><th className="num">전체 상품</th><th className="num">비발디파크</th><th className="num">경쟁시설</th><th className="num">시설 수</th><th className="num">최저가</th><th className="num">평균가</th><th className="num">평균 할인율</th><th className="num">종료·확인불가</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.c.id} onClick={() => setSel(sel === r.c.id ? '' : r.c.id)} style={{ cursor: 'pointer', background: sel === r.c.id ? 'var(--blue-50)' : undefined }}>
                  <td><b>{r.c.name}</b>{r.c.note && <div className="small muted">{r.c.note}</div>}</td>
                  <td className="small">{r.c.type}</td>
                  <td className="small">{METHOD_LABEL[r.c.method]}</td>
                  <td><span className={`badge ${r.st.ready ? 'b-on' : 'b-unknown'}`} title={r.st.message}>{r.st.ready ? '수집 가능' : '수집 불가'}</span></td>
                  <td className="num">{r.total}</td><td className="num">{r.own}</td><td className="num">{r.comp}</td><td className="num">{r.facilities}</td>
                  <td className="num"><b>{won(r.s?.min)}</b></td><td className="num">{won(r.s?.avg)}</td>
                  <td className="num">{r.s?.avgDiscount != null ? `${r.s.avgDiscount}%` : '-'}</td><td className="num">{r.ended}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {sel && (
        <div className="card mt">
          <h2>{CHANNELS.find((c) => c.id === sel)?.name} 판매 상품</h2>
          <ListingTable rows={listings.filter((l) => l.channel === sel)} exportTitle={`${sel}_채널상품`} />
        </div>
      )}
    </>
  );
}
