'use client';
import Link from 'next/link';
import { Building2, Store, Package, Radar, Tag, BadgeDollarSign, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { byFacility, priceChanges, priceStats } from '@/lib/analysis';
import { channelName } from '@/lib/channels';
import { discountRate } from '@/lib/matching';
import { dateOnly, won } from '@/lib/format';
import type { AllData } from '@/lib/server-data';
import { PairBarChart } from '../charts';
import { OriginBadge, SampleBanner, Stat } from '../ui';

export const SPECIAL_DISCOUNT = 30; // 정상가 대비 30% 이상 할인 = 특가

export default function DashboardView({ listings, history, targets, settings, statuses, liveReady }: AllData) {
  const own = new Set(settings.facilities);
  const onSale = listings.filter((l) => l.status === '판매 중');
  const ownListings = onSale.filter((l) => own.has(l.facility));
  const compListings = onSale.filter((l) => !own.has(l.facility));
  const specials = compListings.filter((l) => (discountRate(l.price, l.originalPrice) ?? 0) >= SPECIAL_DISCOUNT || /특가|핫딜|타임딜/.test(l.title));
  const facilities = new Set([...settings.facilities, ...settings.competitorFacilities]);
  const minL = [...onSale].sort((a, b) => a.price - b.price)[0];
  const ready = statuses.filter((s) => s.ready).length;
  const hasSample = listings.some((l) => l.origin === 'sample');
  const changes = priceChanges(history).slice(0, 8);
  const lmap = new Map(listings.map((l) => [l.id, l]));
  const fac = byFacility(onSale).sort((a, b) => (a.min ?? 0) - (b.min ?? 0)).map((f) => ({ name: f.facility.replace(' 어드벤처', ''), min: f.min, avg: f.avg }));

  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow-tag">LIVE MONITOR</span>
          <h1>우리 상품이 어디서, 얼마에<br />팔리고 있는지 한눈에.</h1>
          <p>특가 공급 상품의 재판매 노출과 경쟁시설의 채널별 가격·옵션을 매일 수집해 비교합니다.</p>
          <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
            <Link href="/own" className="btn primary"><Radar size={15} />우리 상품 노출 검색</Link>
            <Link href="/competitor" className="btn">경쟁시설 검색</Link>
          </div>
        </div>
        <div className="terminal">
          <div className="term-bar"><i /><i /><i /><span>monitor — zsh</span></div>
          <pre>{`$ monitor --facility 비발디파크 --channel all
> 채널 ${settings.enabledChannels.length}개 · 시설 ${facilities.size}개 스캔
> 판매 중 상품 ......... ${onSale.length}건
> 비발디파크 노출 ...... ${ownListings.length}건
> 경쟁시설 특가 ........ ${specials.length}건
> 최저가 ............... ${won(minL?.price)}
`}<span className="cursor">█</span></pre>
        </div>
      </section>
      <SampleBanner show={hasSample && !liveReady} />

      <div className="grid g6">
        <Stat icon={<Building2 size={14} />} label="모니터링 중인 시설" value={`${facilities.size}개`} hint={`우리 ${settings.facilities.length} · 경쟁 ${settings.competitorFacilities.length}`} />
        <Stat icon={<Store size={14} />} label="모니터링 판매채널" value={`${settings.enabledChannels.length}개`} hint={`수집 가능 ${ready} · 수집 불가 ${statuses.length - ready}`} />
        <Stat icon={<Package size={14} />} label="확인된 판매상품" value={`${onSale.length.toLocaleString()}건`} hint={`전체 수집 ${listings.length.toLocaleString()}건 중 판매 중`} />
        <Stat icon={<Radar size={14} />} accent label="비발디파크 상품 노출" value={`${ownListings.length}건`} hint={`${new Set(ownListings.map((l) => l.channel)).size}개 채널 · 확인 ${ownListings.filter((l) => l.matchType === '확인됨').length}건`} />
        <Stat icon={<Tag size={14} />} label="경쟁시설 특가 상품" value={`${specials.length}건`} hint={`정상가 대비 ${SPECIAL_DISCOUNT}%↑ 할인 또는 '특가' 표기`} />
        <Stat icon={<BadgeDollarSign size={14} />} label="최저 판매가격" value={won(minL?.price)} hint={minL ? `${minL.facility} · ${channelName(minL.channel)}` : '-'} />
      </div>

      <div className="grid g2 mt">
        <div className="card">
          <h2>우리 시설 특가 공급 현황 <span className="sub">공급가 대비 온라인 노출가</span></h2>
          <table className="data">
            <thead><tr><th>공급 상품</th><th>공급 채널</th><th className="num">공급가</th><th className="num">온라인 최저가</th><th className="num">노출 채널</th><th className="num">공급가 미만</th></tr></thead>
            <tbody>
              {targets.map((t) => {
                const tokens = t.keyword.split(' ').filter((w) => w !== t.facility);
                const ls = ownListings.filter((l) => l.facility === t.facility && tokens.every((w) => l.title.includes(w) || w.length < 2));
                const s = priceStats(ls);
                const below = ls.filter((l) => l.price < t.supplyPrice).length;
                return (
                  <tr key={t.id}>
                    <td><Link href={`/own?target=${t.id}`}><b>{t.productName}</b></Link><div className="small muted">{t.facility} · {t.startedAt} 공급</div></td>
                    <td>{channelName(t.supplyChannel)}</td>
                    <td className="num">{won(t.supplyPrice)}</td>
                    <td className="num"><b>{won(s.min)}</b></td>
                    <td className="num">{new Set(ls.map((l) => l.channel)).size}개</td>
                    <td className="num">{below ? <span className="badge b-low">{below}건</span> : '0건'}</td>
                  </tr>
                );
              })}
              {!targets.length && <tr><td colSpan={6} className="empty">등록된 공급 상품이 없습니다. <Link href="/own">추가하기</Link></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>경쟁시설 가격 비교 <span className="sub">판매 중 상품 기준 · 옵션 혼합</span></h2>
          <PairBarChart data={fac} a={{ key: 'min', name: '최저가' }} b={{ key: 'avg', name: '평균가' }} height={260} />
        </div>
      </div>

      <div className="grid g2 mt">
        <div className="card">
          <h2>최근 가격 변동 <span className="sub"><Link href="/history">전체 이력 보기 →</Link></span></h2>
          <table className="data">
            <thead><tr><th>날짜</th><th>시설</th><th>채널</th><th>상품</th><th className="num">변동</th><th className="num">현재가</th></tr></thead>
            <tbody>
              {changes.map((c, i) => {
                const l = lmap.get(c.listingId);
                return (
                  <tr key={i}>
                    <td className="small">{dateOnly(c.collectedAt)}</td><td className="small">{c.facility}</td><td className="small">{channelName(c.channel)}</td>
                    <td className="small title-cell">{l?.title ?? '-'} {l && <OriginBadge origin={l.origin} />}</td>
                    <td className="num">{c.diff < 0 ? <span className="neg"><ArrowDownRight size={12} />{won(-c.diff)} 인하</span> : <span className="pos"><ArrowUpRight size={12} />{won(c.diff)} 인상</span>}</td>
                    <td className="num"><b>{won(c.price)}</b></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>판매채널 수집 상태 <span className="sub"><Link href="/settings">설정 →</Link></span></h2>
          <div className="status-list">
            {statuses.map((s) => (
              <div className="status-item" key={s.channel}>
                <div><b>{channelName(s.channel)}</b><div className="msg">{s.message}</div></div>
                <span className={`badge ${s.ready ? 'b-on' : 'b-unknown'}`}>{s.ready ? '수집 가능' : '수집 불가'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
