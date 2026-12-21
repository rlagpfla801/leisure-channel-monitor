'use client';
/** PC 버전: 팀 공유용 웹 버전으로 데이터 보내기 설정 */
import { useEffect, useState } from 'react';
import { Globe, Loader2, Save, Send } from 'lucide-react';

type S = { url: string; hasToken: boolean; includeSales: boolean; last: { at: string; ok: boolean; message: string; bytes?: number } | null };

export default function WebSyncPanel() {
  const [s, setS] = useState<S | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: 'ok' | 'err'; s: string } | null>(null);
  const load = async () => setS(await (await fetch('/api/web-sync', { cache: 'no-store' })).json());
  useEffect(() => { load(); }, []);
  if (!s) return null;

  async function save(push: boolean) {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/web-sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: s!.url, token: token || undefined, includeSales: s!.includeSales, push }) });
      const j = await res.json();
      if (!res.ok) setMsg({ t: 'err', s: j.error || j.last?.message || '실패' });
      else setMsg({ t: 'ok', s: push ? `웹에 반영했습니다. 팀원은 ${s!.url} 에서 바로 볼 수 있습니다.` : '저장했습니다. 이제 수집·판매 파일 업로드가 끝날 때마다 웹에 자동 반영됩니다.' });
      setToken(''); await load();
    } finally { setBusy(false); }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h2><Globe size={15} />팀 공유 (웹 버전 자동 반영) <span className="sub">PC에서 수집·업로드가 끝날 때마다 웹 버전으로 데이터를 보냅니다 · 팀원은 링크만 열면 됩니다</span></h2>
      {msg && <div className="sample-banner" style={msg.t === 'ok' ? { background: 'var(--good-bg)', borderColor: '#a7f3d0', color: 'var(--good)' } : undefined}>{msg.s}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr) auto auto auto', gap: 8, alignItems: 'end' }}>
        <div className="field"><label>웹 버전 주소</label><input value={s.url} onChange={(e) => setS({ ...s, url: e.target.value })} /></div>
        <div className="field"><label>공유 비밀번호 (Vercel의 SYNC_TOKEN과 같게){s.hasToken && ' · 저장됨'}</label><input type="password" value={token} placeholder={s.hasToken ? '변경할 때만 입력' : 'SYNC_TOKEN 값'} onChange={(e) => setToken(e.target.value)} /></div>
        <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center', height: 34 }}><input type="checkbox" checked={s.includeSales} onChange={(e) => setS({ ...s, includeSales: e.target.checked })} />판매 실적 포함 (팀 비밀번호로 보호)</label>
        <button className="btn" onClick={() => save(false)} disabled={busy}><Save size={14} />저장</button>
        <button className="btn primary" onClick={() => save(true)} disabled={busy || (!s.hasToken && !token)}>{busy ? <Loader2 size={14} className="spin" /> : <Send size={14} />}지금 웹에 보내기</button>
      </div>
      <p className="small muted" style={{ marginBottom: 0 }}>
        마지막 반영: {s.last ? <span className={s.last.ok ? 'pos' : 'neg'}>{new Date(s.last.at).toLocaleString('ko-KR')} · {s.last.message}{s.last.bytes ? ` (${Math.round(s.last.bytes / 1024)}KB)` : ''}</span> : '아직 없음'}
        {' · '}화면 캡처 이미지는 PC에만 있고 웹으로 보내지 않습니다.
      </p>
    </div>
  );
}
