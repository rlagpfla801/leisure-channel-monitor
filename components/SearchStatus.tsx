'use client';
import { AlertTriangle } from 'lucide-react';
import { channelName } from '@/lib/channels';
import type { CollectorStatus } from '@/lib/types';

/** 검색 결과 상단: 어떤 채널이 수집되었고 어떤 채널이 수집 불가인지 명확히 표시 */
export default function SearchStatus({ statuses, errors, mode }: { statuses: CollectorStatus[]; errors?: { collector: string; message: string }[]; mode: 'live' | 'sample' }) {
  const unavailable = statuses.filter((s) => !s.ready);
  const pending = statuses.filter((s) => s.state === 'pending');
  const blocked = statuses.filter((s) => s.state === 'unavailable');
  return (
    <div className="card strip">
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
        <b>수집 범위</b>
        <span>수집 중 <b>{statuses.length - unavailable.length}</b>개 채널</span>
        <span className="muted">|</span>
        {!!pending.length && <span>연결 필요: {pending.map((s) => <span key={s.channel} className="badge b-pending" style={{ marginRight: 4 }} title={s.message}>{channelName(s.channel)}</span>)}</span>}
        {!!blocked.length && <span>수집 불가: {blocked.map((s) => <span key={s.channel} className="badge b-off" style={{ marginRight: 4 }} title={s.message}>{channelName(s.channel)}</span>)}</span>}
        {mode === 'sample' && <span className="badge b-sample">샘플 데이터 결과</span>}
      </div>
      {!!errors?.length && (
        <div style={{ marginTop: 8, color: 'var(--bad)', fontSize: 12.5 }}>
          <AlertTriangle size={13} /> 수집 오류: {errors.map((e) => `${e.collector} – ${e.message}`).join(' / ')}
        </div>
      )}
    </div>
  );
}
