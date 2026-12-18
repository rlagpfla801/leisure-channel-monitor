/** robots.txt 확인 (기록·표시용). 사용자가 버튼으로 실행하는 수동 수집과 예약 자동 수집을 구분하는 데 씁니다. */
export async function checkRobots(pageUrl) {
  const u = new URL(pageUrl);
  try {
    const res = await fetch(`${u.origin}/robots.txt`, { signal: AbortSignal.timeout(8000) });
    if (res.status >= 400 && res.status < 500) return { status: 'none', summary: 'robots.txt 없음 (제한 없음)' };
    if (!res.ok) return { status: 'unknown', summary: `robots.txt 응답 ${res.status}` };
    const txt = await res.text();
    const groups = [];
    let cur = null, lastAgent = false;
    for (const raw of txt.split(/\r?\n/)) {
      const line = raw.replace(/#.*/, '').trim();
      const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === 'user-agent') { if (!cur || !lastAgent) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastAgent = true; continue; }
      lastAgent = false;
      if (cur && (k === 'allow' || k === 'disallow') && v) cur.rules.push({ allow: k === 'allow', path: v });
    }
    const star = groups.filter((g) => g.agents.includes('*')).flatMap((g) => g.rules);
    const path = u.pathname + u.search;
    const matches = star.filter((r) => path.startsWith(r.path.replace(/\*.*$/, '')));
    const disallowed = matches.some((r) => !r.allow && r.path === '/') || matches.some((r) => !r.allow && r.path.length > 1);
    const allowed = matches.some((r) => r.allow);
    const status = disallowed ? (allowed ? 'conflict' : 'disallow') : 'allow';
    const summary = { allow: '일반 로봇 허용', disallow: '일반 로봇 비허용', conflict: '일반 로봇 규칙 충돌(허용·금지 동시 존재)' }[status];
    return { status, summary };
  } catch (e) {
    return { status: 'unknown', summary: `robots.txt 확인 실패: ${e.message}` };
  }
}
