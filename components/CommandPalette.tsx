'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft, LayoutDashboard, Radar, Swords, Store, LineChart, Settings, Building2 } from 'lucide-react';

const PAGES = [
  { path: '/', label: '대시보드', icon: LayoutDashboard },
  { path: '/own', label: '우리 시설 노출 모니터링', icon: Radar },
  { path: '/competitor', label: '경쟁시설 가격 모니터링', icon: Swords },
  { path: '/channels', label: '판매채널별 분석', icon: Store },
  { path: '/history', label: '가격 변동 이력', icon: LineChart },
  { path: '/settings', label: '모니터링 설정', icon: Settings },
];
const FACILITIES = ['캐리비안베이', '롯데월드 어드벤처', '에버랜드', '서울랜드', '웅진플레이도시', '테르메덴', '아쿠아필드'];

type Item = { key: string; label: string; hint: string; icon: any; run: () => void };

/**
 * ⌘K / Ctrl+K 통합 검색. 페이지 이동 또는 시설명 바로 조사.
 * go(path, q?) : 페이지 이동 방식(라우터 / 해시)을 호출 측에서 주입
 */
export default function CommandPalette({ go }: { go: (path: string, q?: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => input.current?.focus(), 0); } }, [open]);

  const items: Item[] = useMemo(() => {
    const t = q.trim();
    const out: Item[] = [];
    if (t) {
      out.push({ key: 'c:' + t, label: `'${t}' 경쟁시설로 조사`, hint: '경쟁시설 가격', icon: Swords, run: () => go('/competitor', t) });
      out.push({ key: 'o:' + t, label: `'${t}' 우리 상품 노출 검색`, hint: '우리 시설 노출', icon: Radar, run: () => go('/own', t) });
    }
    PAGES.filter((p) => !t || p.label.includes(t)).forEach((p) => out.push({ key: p.path, label: p.label, hint: '페이지', icon: p.icon, run: () => go(p.path) }));
    FACILITIES.filter((f) => !t || f.includes(t)).forEach((f) => out.push({ key: 'f:' + f, label: f, hint: '시설 조사', icon: Building2, run: () => go('/competitor', f) }));
    return out;
  }, [q, go]);

  const pick = (i: number) => { const it = items[i]; if (it) { setOpen(false); it.run(); } };

  return (
    <>
      <button className="cmdk-trigger" onClick={() => setOpen(true)} aria-label="통합 검색 열기">
        <Search size={14} /><span>시설·상품·메뉴 검색</span><kbd>⌘K</kbd>
      </button>
      {open && (
        <div className="cmdk-back" onMouseDown={() => setOpen(false)}>
          <div className="cmdk" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="통합 검색">
            <div className="cmdk-input">
              <Search size={16} />
              <input ref={input} value={q} placeholder="시설명이나 메뉴를 입력하세요 (예: 캐리비안베이)"
                onChange={(e) => { setQ(e.target.value); setIdx(0); }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
                  if (e.key === 'Enter') { e.preventDefault(); pick(idx); }
                }} />
              <kbd>ESC</kbd>
            </div>
            <ul className="cmdk-list">
              {items.map((it, i) => {
                const Icon = it.icon;
                return (
                  <li key={it.key} className={i === idx ? 'on' : ''} onMouseEnter={() => setIdx(i)} onClick={() => pick(i)}>
                    <Icon size={15} /><span className="lb">{it.label}</span><span className="ht">{it.hint}</span>{i === idx && <CornerDownLeft size={13} />}
                  </li>
                );
              })}
              {!items.length && <li className="none">결과 없음</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

/** 다른 화면에서 통합 검색어를 받아 즉시 조사하기 위한 이벤트 */
export const PALETTE_EVENT = 'lm-search';
