'use client';
import { ImageOff, ExternalLink, FlaskConical, CheckCircle2 } from 'lucide-react';
import type { DataOrigin, ExposureStatus, MatchType } from '@/lib/types';

export function Stat({ label, value, hint, accent, icon }: { label: string; value: React.ReactNode; hint?: React.ReactNode; accent?: boolean; icon?: React.ReactNode }) {
  return (
    <div className={`stat ${accent ? 'accent' : ''}`}>
      <div className="label">{icon}{label}</div>
      <div className="value">{value}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export function OriginBadge({ origin }: { origin: DataOrigin }) {
  return origin === 'sample'
    ? <span className="badge b-sample" title="화면 시연용 가상 데이터"><FlaskConical size={11} />샘플 데이터</span>
    : <span className="badge b-live" title="공식 API로 실제 수집한 데이터"><CheckCircle2 size={11} />실제 수집</span>;
}

export function MatchBadge({ type, score }: { type: MatchType; score?: number }) {
  return type === '확인됨'
    ? <span className="badge b-confirmed" title={`일치도 ${score ?? ''}점`}>확인된 노출</span>
    : <span className="badge b-estimated" title={`일치도 ${score ?? ''}점 – 유사 상품 추정`}>추정 유사상품</span>;
}

export function StatusBadge({ status }: { status: ExposureStatus }) {
  const cls = status === '판매 중' ? 'b-on' : status === '판매 종료' ? 'b-off' : 'b-unknown';
  return <span className={`badge ${cls}`}>{status}</span>;
}

export function Thumb({ src, href, alt }: { src?: string | null; href: string; alt: string }) {
  const inner = src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className="thumb" src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer"
        onError={(e) => { const el = e.currentTarget; el.replaceWith(Object.assign(document.createElement('div'), { className: 'thumb-empty', innerText: '이미지\n확인 불가' })); }} />
    : <div className="thumb-empty"><span><ImageOff size={14} /><br />이미지<br />확인 불가</span></div>;
  return <a href={href} target="_blank" rel="noopener noreferrer" title="판매 페이지로 이동">{inner}</a>;
}

export function SaleLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn sm" style={{ textDecoration: 'none' }}>
      판매페이지 <ExternalLink size={12} />
    </a>
  );
}

export function SampleBanner({ show, text }: { show: boolean; text?: string }) {
  if (!show) return null;
  return (
    <div className="sample-banner">
      <FlaskConical size={16} />
      <div>
        <b>샘플 데이터 표시 중</b> – {text ?? '수집 API 키가 아직 설정되지 않아 화면 설계용 가상 데이터를 보여주고 있습니다. 실제 가격이 아닙니다.'}{' '}
        <a href="/settings">모니터링 설정에서 API 연결 상태 확인 →</a>
      </div>
    </div>
  );
}

export function CollectBadge({ state }: { state: 'ready' | 'pending' | 'unavailable' }) {
  if (state === 'ready') return <span className="badge b-on">수집 중</span>;
  if (state === 'pending') return <span className="badge b-pending" title="API 키를 넣으면 수집이 시작됩니다">연결 필요</span>;
  return <span className="badge b-off" title="공개 API가 없어 자동 수집할 수 없는 채널">수집 불가</span>;
}
