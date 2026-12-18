'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Radar, Swords, Store, LineChart, Settings } from 'lucide-react';

const MENU = [
  { href: '/', label: '대시보드', icon: LayoutDashboard },
  { href: '/own', label: '우리 시설 노출 모니터링', icon: Radar, n: 1 },
  { href: '/competitor', label: '경쟁시설 가격 모니터링', icon: Swords, n: 2 },
  { href: '/channels', label: '판매채널별 분석', icon: Store, n: 3 },
  { href: '/history', label: '가격 변동 이력', icon: LineChart, n: 4 },
  { href: '/settings', label: '모니터링 설정', icon: Settings, n: 5 },
];

export default function Sidebar() {
  const path = usePathname();
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="logo"><i>L</i>레저 판매채널 모니터</span>
        <small>비발디파크 레저영업 · 온라인 유통 모니터링</small>
      </div>
      <nav className="nav">
        {MENU.map((m) => {
          const on = m.href === '/' ? path === '/' : path.startsWith(m.href);
          const Icon = m.icon;
          return (
            <Link key={m.href} href={m.href} className={on ? 'active' : ''}>
              <Icon size={17} />
              <span style={{ flex: 1 }}>{m.label}</span>
              {m.n && <span className="num">{m.n}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-foot">가격·노출 정보는 수집 시점 기준이며 판매처 사정에 따라 달라질 수 있습니다.</div>
    </aside>
  );
}
