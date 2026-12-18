'use client';
import { Sparkles } from 'lucide-react';
import type { Insight } from '@/lib/insights';

/** 모니터링·AI 분석 영역 – 우선순위 태그가 붙은 인사이트 인박스 */
export default function InsightPanel({ items, title = 'AI 인사이트', className = '' }: { items: Insight[]; title?: string; className?: string }) {
  return (
    <section className={`insight ${className}`}>
      <header>
        <span className="ai-mark"><Sparkles size={13} /></span>
        <b>{title}</b>
        <span className="insight-sub">수집 데이터 자동 분석 · {items.length}건</span>
      </header>
      <ul>
        {items.map((it, i) => (
          <li key={i}>
            <span className={`prio ${it.level.toLowerCase()}`}>{it.level}</span>
            <div><div className="it-title">{it.title}</div><div className="it-detail">{it.detail}</div></div>
          </li>
        ))}
        {!items.length && <li className="none">특이 신호가 없습니다.</li>}
      </ul>
    </section>
  );
}
