'use client';
import { useState } from 'react';
import { Save } from 'lucide-react';
import { CHANNELS, METHOD_LABEL, channelName } from '@/lib/channels';
import type { AllData } from '@/lib/server-data';
import type { ChannelId } from '@/lib/types';

const ENV = [
  { k: 'NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY', d: 'DB 저장 (상품·가격 이력·설정)', link: 'https://supabase.com/dashboard' },
  { k: 'NAVER_CLIENT_ID / NAVER_CLIENT_SECRET', d: '네이버쇼핑 검색 API – G마켓·옥션·11번가·SSG·롯데ON·인터파크 등 입점 판매처 포함', link: 'https://developers.naver.com/apps' },
  { k: 'ELEVENST_API_KEY', d: '11번가 오픈API 상품검색', link: 'https://openapi.11st.co.kr' },
  { k: 'COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY', d: '쿠팡 파트너스 Open API', link: 'https://partners.coupang.com' },
  { k: 'KLOOK_AFFILIATE_API_KEY / KLOOK_API_ENDPOINT', d: '클룩 제휴 API (제휴 계약 필요)', link: 'https://affiliate.klook.com' },
  { k: 'KKDAY_PARTNER_API_KEY / KKDAY_API_ENDPOINT', d: 'KKday 파트너 API (제휴 계약 필요)', link: 'https://www.kkday.com/ko/affiliate' },
  { k: 'CRON_SECRET', d: '자동 수집 엔드포인트 보호 토큰', link: '' },
];

export default function SettingsView({ settings, statuses, db, liveReady }: AllData) {
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState('');
  const toggle = (id: ChannelId) => setS({ ...s, enabledChannels: s.enabledChannels.includes(id) ? s.enabledChannels.filter((c) => c !== id) : [...s.enabledChannels, id] });
  async function save() {
    const res = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
    setMsg(res.ok ? (db === 'memory' ? '저장됨 (메모리 저장소 – 서버 재시작 시 초기화. Supabase 연결 시 영구 저장)' : '저장되었습니다.') : '저장 실패');
  }
  return (
    <>
      <div className="topbar"><div><h1>모니터링 설정</h1><p>모니터링 대상 시설·채널, 수집 주기, API 연결 상태를 관리합니다.</p></div>
        <button className="btn primary" onClick={save}><Save size={15} />설정 저장</button></div>
      {msg && <div className="sample-banner" style={{ background: 'var(--good-bg)', borderColor: '#a7f3d0', color: 'var(--good)' }}>{msg}</div>}
      <div className="grid g3">
        <div className="card">
          <h2>시스템 상태</h2>
          <dl className="kv">
            <dt>데이터 저장소</dt><dd>{db === 'supabase' ? <span className="badge b-on">Supabase 연결됨</span> : <span className="badge b-unknown">메모리 (임시)</span>}</dd>
            <dt>실데이터 수집</dt><dd>{liveReady ? <span className="badge b-live">수집 API 연결됨</span> : <span className="badge b-sample">샘플 데이터 모드</span>}</dd>
            <dt>수집 가능 채널</dt><dd>{statuses.filter((x) => x.ready).length} / {statuses.length}</dd>
          </dl>
        </div>
        <div className="card">
          <h2>모니터링 시설</h2>
          <div className="field"><label>우리 시설 (쉼표 구분)</label><input value={s.facilities.join(', ')} onChange={(e) => setS({ ...s, facilities: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></div>
          <div className="field" style={{ marginTop: 10 }}><label>경쟁시설 (쉼표 구분 · 자동 수집 대상)</label><input value={s.competitorFacilities.join(', ')} onChange={(e) => setS({ ...s, competitorFacilities: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></div>
        </div>
        <div className="card">
          <h2>자동 수집 주기</h2>
          <div className="field"><label>수집 간격</label>
            <select value={s.intervalHours} onChange={(e) => setS({ ...s, intervalHours: Number(e.target.value) })}>
              {[1, 3, 6, 12, 24].map((h) => <option key={h} value={h}>{h === 24 ? '매일 1회' : `${h}시간마다`}</option>)}
            </select></div>
          <p className="small muted">스케줄러(Vercel Cron 또는 GitHub Actions)가 <code className="env">/api/cron/collect</code>를 호출하면, 마지막 수집 후 설정 간격이 지난 경우에만 수집합니다.</p>
        </div>
      </div>
      <div className="card mt">
        <h2>판매채널 설정 및 수집 상태 <span className="sub">체크 해제한 채널은 자동 수집에서 제외</span></h2>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>사용</th><th>채널</th><th>수집 방식</th><th>상태</th><th>상세</th></tr></thead>
            <tbody>{CHANNELS.map((c) => { const st = statuses.find((x) => x.channel === c.id)!; return (
              <tr key={c.id}><td><input type="checkbox" checked={s.enabledChannels.includes(c.id)} onChange={() => toggle(c.id)} /></td>
                <td><b>{channelName(c.id)}</b></td><td className="small">{METHOD_LABEL[c.method]}</td>
                <td><span className={`badge ${st.ready ? 'b-on' : 'b-unknown'}`}>{st.ready ? '수집 가능' : '수집 불가'}</span></td>
                <td className="small">{st.message}</td></tr>); })}</tbody>
          </table>
        </div>
      </div>
      <div className="card mt">
        <h2>API 키 설정 안내 <span className="sub">값은 화면이 아니라 서버 환경변수(.env.local 또는 Vercel 환경변수)에 입력합니다</span></h2>
        <table className="data">
          <thead><tr><th>환경변수</th><th>용도</th><th>발급처</th></tr></thead>
          <tbody>{ENV.map((e) => <tr key={e.k}><td><code className="env">{e.k}</code></td><td className="small">{e.d}</td><td className="small">{e.link && <a href={e.link} target="_blank" rel="noopener noreferrer">{e.link.replace('https://', '')}</a>}</td></tr>)}</tbody>
        </table>
        <p className="small muted" style={{ marginTop: 10 }}>수집 원칙: 공식 검색·쇼핑 API와 제휴 데이터만 사용하며, 로그인·접근 권한이 필요한 정보는 우회하지 않습니다. 허용된 수집 경로가 없는 채널(카카오톡 쇼핑, 야놀자, 여기어때 등)은 &apos;수집 불가&apos;로 표시됩니다.</p>
      </div>
    </>
  );
}
