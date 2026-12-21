'use client';
import { CollectBadge } from '../ui';
import { useState } from 'react';
import { Save } from 'lucide-react';
import { CHANNELS, METHOD_LABEL, channelName } from '@/lib/channels';
import type { AllData } from '@/lib/server-data';
import type { ChannelId } from '@/lib/types';
import PriceLinksPanel from '../PriceLinksPanel';
import WebSyncPanel from '../WebSyncPanel';

const ENV = [
  { k: 'NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY', d: 'DB 저장 (상품·가격 이력·설정)', link: 'https://supabase.com/dashboard' },
  { k: 'NAVER_API_HUB_CLIENT_ID / NAVER_API_HUB_CLIENT_SECRET', d: '네이버 API HUB 검색(웹문서·블로그·카페) – 판매 링크·재판매 언급 탐지. 쇼핑 검색 API는 2026-07-31 종료', link: 'https://www.ncloud.com/product/applicationService/naverApiHub' },
  { k: 'ELEVENST_API_KEY', d: '11번가 오픈API 상품검색', link: 'https://openapi.11st.co.kr' },
  { k: 'COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY', d: '쿠팡 파트너스 Open API', link: 'https://partners.coupang.com' },
  { k: 'KLOOK_AFFILIATE_API_KEY / KLOOK_API_ENDPOINT', d: '클룩 제휴 API (제휴 계약 필요)', link: 'https://affiliate.klook.com' },
  { k: 'KKDAY_PARTNER_API_KEY / KKDAY_API_ENDPOINT', d: 'KKday 파트너 API (제휴 계약 필요)', link: 'https://www.kkday.com/ko/affiliate' },
  { k: 'CRON_SECRET', d: '자동 수집 엔드포인트 보호 토큰', link: '' },
];

export default function SettingsView({ settings, statuses, db, liveReady, envCheck, local, localKeys }: AllData) {
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState('');
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [keyState, setKeyState] = useState(localKeys);
  async function saveKeys() {
    const res = await fetch('/api/local-keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(keys) });
    const j = await res.json();
    if (res.ok) { setKeyState(j.keys); setKeys({}); setMsg('API 키를 이 PC에 저장했습니다. 새로고침하면 채널 상태가 바뀝니다.'); } else setMsg(j.error);
  }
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
      {local && <WebSyncPanel />}
      {local && <PriceLinksPanel facilities={[...settings.facilities, ...settings.competitorFacilities]} />}
      {local && (
        <div className="card guide">
          <h2>이 PC에서 쓸 API 키 <span className="sub">PC 실행 버전은 샘플 데이터를 쓰지 않습니다. 키는 이 PC의 local-data/api-keys.json 에만 저장되고 화면에 다시 표시되지 않습니다.</span></h2>
          <div className="grid g2">
            {keyState.map((k) => (
              <div key={k.name} className="field"><label>{k.name} {k.set ? <span className="badge b-on">저장됨</span> : <span className="badge b-pending">없음</span>}</label>
                <input type="password" autoComplete="off" placeholder={k.set ? '바꾸려면 새 값 입력 (비워 두면 유지)' : '값 붙여넣기'} value={keys[k.name] ?? ''} onChange={(e) => setKeys({ ...keys, [k.name]: e.target.value })} /></div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
            <button className="btn primary" onClick={saveKeys} disabled={!Object.values(keys).some((v) => v.trim())}><Save size={15} />키 저장</button>
            <span className="small muted">네이버 API HUB 키는 Vercel에 넣었던 것과 같은 값을 쓰면 됩니다. 키가 없어도 [상품 노출 구좌]에서 수집한 실제 상품·가격은 가격 화면에 자동 반영됩니다.</span>
          </div>
        </div>
      )}
      {!liveReady && (
        <div className="card guide">
          <h2>실제 데이터 수집 시작하기 <span className="sub">지금은 API 키가 없어 &apos;연결 필요&apos; 상태입니다. 오류가 아니라 키를 기다리는 상태예요.</span></h2>
          <ol>
            <li><b>네이버 클라우드 가입</b> – <a href="https://www.ncloud.com" target="_blank" rel="noopener noreferrer">ncloud.com</a>에 네이버 아이디로 가입 → 결제수단(카드) 등록. 검색 API는 현재 한시 무료입니다.</li>
            <li><b>API HUB 이용 신청</b> – 콘솔 → Services → Application Services → <b>NAVER API HUB</b> → Subscription에서 이용 신청·약관 동의</li>
            <li><b>Application 등록</b> – NAVER API HUB → Application → 등록 → API에서 <b>검색</b>(웹문서·블로그·카페글) 선택 → 저장 후 <b>인증 정보</b>에서 Client ID와 Client Secret 복사</li>
            <li><b>Vercel에 키 입력</b> – Vercel 프로젝트 → Settings → Environment Variables에서 <code className="env">NAVER_API_HUB_CLIENT_ID</code>, <code className="env">NAVER_API_HUB_CLIENT_SECRET</code> 추가 (Production 체크)</li>
            <li><b>재배포</b> – Deployments → 맨 위 배포의 ⋯ → <b>Redeploy</b>. 1~2분 뒤 이 화면에서 채널들이 &apos;수집 중&apos;으로 바뀝니다.</li>
            <li><b>(선택) 기록 저장</b> – 가격 이력을 계속 쌓으려면 Supabase를 연결하세요 (README 3번).</li>
          </ol>
          <p className="small muted" style={{ margin: '8px 0 0' }}>네이버 쇼핑 검색 API는 2026-07-31 종료되어 developers.naver.com에서는 더 이상 신청할 수 없습니다. API HUB 검색 결과는 판매 링크·블로그·카페 요약문에서 가격을 읽기 때문에 모두 &apos;추정&apos;으로 표시되며, 판매 페이지에서 확인이 필요합니다. 카카오톡 쇼핑·야놀자·여기어때는 공개 API가 없어 키를 넣어도 &apos;수집 불가&apos;로 남습니다. 쿠팡·11번가·클룩·KKday는 각 사 파트너 API 키를 추가로 넣으면 직접 수집이 더해집니다.</p>
        </div>
      )}
      <div className="grid g3 mt">
        <div className="card">
          <h2>시스템 상태</h2>
          <dl className="kv">
            <dt>데이터 저장소</dt><dd>{db === 'supabase' ? <span className="badge b-on">Supabase 연결됨</span> : db === 'local' ? <span className="badge b-on">이 PC에 저장 (local-data)</span> : <span className="badge b-unknown">메모리 (임시)</span>}</dd>
            <dt>실데이터 수집</dt><dd>{local ? <span className="badge b-live">PC 실행 · 실제 데이터만</span> : liveReady ? <span className="badge b-live">수집 API 연결됨</span> : <span className="badge b-sample">샘플 데이터 모드</span>}</dd>
            <dt>수집 가능 채널</dt><dd>{statuses.filter((x) => x.ready).length} / {statuses.length}</dd>
            {envCheck && <>
              <dt>이 사이트의 Vercel 주소</dt><dd className="small">{envCheck.project ?? '로컬/미리보기'}{envCheck.vercelEnv ? ` (${envCheck.vercelEnv})` : ''}</dd>
              <dt>감지된 키 이름</dt><dd className="small">{envCheck.names.length ? envCheck.names.join(', ') : <span className="badge b-pending">없음</span>}</dd>
            </>}
          </dl>
          <p className="small muted" style={{ margin: '8px 0 0' }}>키 값은 표시하지 않고 이름만 보여줍니다. 여기에 키 이름이 없으면 이 주소의 Vercel 프로젝트에 키가 안 들어갔거나, 넣은 뒤 재배포가 안 된 상태입니다.</p>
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
                <td><CollectBadge state={st.state} /></td>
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
