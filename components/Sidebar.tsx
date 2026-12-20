'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { LayoutDashboard, Radar, Swords, Store, LineChart, Settings, ChevronDown, ScanEye, Receipt } from 'lucide-react';
import CommandPalette, { PALETTE_EVENT } from './CommandPalette';
import { APP_VERSION } from '@/lib/version';

export const NAV = [
  { section: '노출 모니터링', items: [
    { href: '/exposure', label: '상품 노출 구좌', icon: ScanEye },
  ] },
  { section: '데일리 판매 실적', items: [
    { href: '/sales', label: '판매 실적 현황', icon: Receipt },
  ] },
  { section: '가격 모니터링', items: [
    { href: '/', label: '대시보드', icon: LayoutDashboard },
    { href: '/own', label: '우리 시설 노출', icon: Radar },
    { href: '/competitor', label: '경쟁시설 가격', icon: Swords },
  ] },
  { section: '분석', items: [
    { href: '/channels', label: '판매채널 분석', icon: Store },
    { href: '/history', label: '가격 변동 이력', icon: LineChart },
  ] },
  { section: '워크스페이스', items: [
    { href: '/settings', label: '가격 수집 설정', icon: Settings },
  ] },
];

/** 왼쪽 사이드바 (컴팩트 내비게이션) */
export default function Sidebar() {
  const path = usePathname();
  const router = useRouter();
  const go = useCallback((p: string, q?: string) => {
    (window as any).__lmQuery = q ? { page: p, q } : null;
    if (path === p && q) window.dispatchEvent(new CustomEvent(PALETTE_EVENT, { detail: { page: p, q } }));
    else router.push(p);
  }, [path, router]);
  return (
    <aside className="side">
      <div className="ws"><span className="ws-logo">L</span><span className="ws-name">비발디파크 레저영업</span><ChevronDown size={13} /></div>
      <CommandPalette go={go} />
      {NAV.map((g) => (
        <div key={g.section} className="side-group">
          <div className="side-h">{g.section}</div>
          {g.items.map((m) => {
            const on = m.href === '/' ? path === '/' : path.startsWith(m.href);
            const Icon = m.icon;
            return <Link key={m.href} href={m.href} className={`side-a ${on ? 'on' : ''}`}><Icon size={15} />{m.label}</Link>;
          })}
        </div>
      ))}
      <div className="side-foot"><span className="dot" />버전 {APP_VERSION}</div>
    </aside>
  );
}
