'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback } from 'react';
import CommandPalette, { PALETTE_EVENT } from './CommandPalette';
import { ArrowRight } from 'lucide-react';

const MENU = [
  { href: '/', label: '대시보드' },
  { href: '/own', label: '우리 시설 노출' },
  { href: '/competitor', label: '경쟁시설 가격' },
  { href: '/channels', label: '채널 분석' },
  { href: '/history', label: '가격 변동' },
  { href: '/settings', label: '설정' },
];

/** 상단 내비게이션 바 */
export default function Sidebar() {
  const path = usePathname();
  const router = useRouter();
  const go = useCallback((p: string, q?: string) => {
    (window as any).__lmQuery = q ? { page: p, q } : null;
    if (path === p && q) window.dispatchEvent(new CustomEvent(PALETTE_EVENT, { detail: { page: p, q } }));
    else router.push(p);
  }, [path, router]);
  return (
    <header className="topnav">
      <div className="topnav-in">
        <Link href="/" className="logo"><span className="mark">▲</span>레저모니터<span className="slash">/</span><span className="org">비발디파크</span></Link>
        <nav>
          {MENU.map((m) => {
            const on = m.href === '/' ? path === '/' : path.startsWith(m.href);
            return <Link key={m.href} href={m.href} className={on ? 'on' : ''}>{m.label}</Link>;
          })}
        </nav>
        <CommandPalette go={go} />
        <Link href="/own" className="btn primary sm">노출 검색 <ArrowRight size={13} /></Link>
      </div>
    </header>
  );
}
