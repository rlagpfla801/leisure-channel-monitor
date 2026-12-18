/** 수집 결과 → 사람이 보는 HTML 리포트 */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const STATUS = { success: ['수집 성공', '#0a7a3d'], no_products: ['미발견 (상품 카드 없음)', '#b26a00'], blocked: ['접근 제한', '#c0262d'], failed: ['수집 실패', '#c0262d'] };
const won = (n) => (n == null ? '-' : n.toLocaleString('ko-KR') + '원');

export function renderReport(run) {
  const pages = run.pages.map((p) => {
    const [label, color] = STATUS[p.status] ?? [p.status, '#555'];
    const mine = p.items.filter((i) => i.side);
    const sections = [...new Set(p.items.map((i) => i.section))];
    const rows = (list) => list.map((i) => `<tr class="${i.side ?? ''}"><td>${esc(i.section)}</td><td class="n">${i.positionInSection}</td><td class="n">${i.positionOnPage}</td><td>${i.side === 'own' ? '<b class="own">자사</b>' : i.side === 'competitor' ? '<b class="comp">경쟁사</b>' : '-'}${i.keyword ? `<div class="s">${esc(i.keyword)} · ${esc(i.basis)}</div>` : ''}</td><td>${esc(i.brand)}</td><td>${esc(i.name)}${i.isAd ? ' <span class="ad">AD</span>' : ''}</td><td class="n">${won(i.price)}</td><td class="n">${i.discountRate != null ? i.discountRate + '%' : '-'}</td><td>${i.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">상세</a>` : '-'}</td></tr>`).join('');
    return `<section>
      <h2>${esc(p.label)} <span class="st" style="background:${color}">${label}</span></h2>
      <div class="meta">채널 ${esc(p.channel)} · ${esc(p.url)} · HTTP ${p.httpStatus ?? '-'} · ${esc(p.mode)} · ${new Date(p.finishedAt).toLocaleString('ko-KR')}<br>
      robots.txt: ${esc(p.robots?.summary)}${p.reason ? `<br><b>사유:</b> ${esc(p.reason)}` : ''}</div>
      <div class="kpi"><div><b>${p.items.length}</b>추출 상품</div><div><b>${sections.length}</b>구좌</div><div><b>${p.items.filter((i) => i.side === 'own').length}</b>자사</div><div><b>${p.items.filter((i) => i.side === 'competitor').length}</b>경쟁사</div><div><b>${p.items.filter((i) => i.price != null).length}</b>가격 확인</div><div><b>${p.items.filter((i) => i.isAd).length}</b>광고 표시</div></div>
      ${mine.length ? `<h3>자사·경쟁사 키워드 일치</h3><table><thead><tr><th>구좌</th><th>구좌 내 순서</th><th>페이지 순서</th><th>구분</th><th>브랜드</th><th>상품명</th><th>판매가</th><th>할인율</th><th>URL</th></tr></thead><tbody>${rows(mine)}</tbody></table>` : '<p class="s">키워드에 해당하는 자사·경쟁사 상품은 이 페이지에서 확인되지 않았습니다 (미노출).</p>'}
      ${p.items.length ? `<details><summary>추출된 전체 상품 ${p.items.length}개 보기</summary><table><thead><tr><th>구좌</th><th>구좌 내 순서</th><th>페이지 순서</th><th>구분</th><th>브랜드</th><th>상품명</th><th>판매가</th><th>할인율</th><th>URL</th></tr></thead><tbody>${rows(p.items)}</tbody></table></details>` : ''}
      ${p.screenshot ? `<p><a href="${esc(p.screenshot)}" target="_blank">화면 캡처 원본 보기</a></p><img class="shot" src="${esc(p.screenshot)}">` : ''}
    </section>`;
  }).join('');
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><title>수집 테스트 리포트</title><style>
  body{font-family:-apple-system,'Malgun Gothic','Noto Sans KR',sans-serif;margin:0;background:#f5f7fb;color:#1b2333}
  header{background:#fff;border-bottom:1px solid #e3e8f0;padding:20px 32px}h1{margin:0;font-size:20px}header p{margin:6px 0 0;color:#667085;font-size:13px}
  section{background:#fff;border:1px solid #e3e8f0;border-radius:10px;margin:20px 32px;padding:20px}h2{font-size:17px;margin:0 0 6px}h3{font-size:14px;margin:18px 0 8px}
  .st{color:#fff;font-size:12px;padding:3px 8px;border-radius:99px;margin-left:6px;vertical-align:2px}.meta{font-size:12px;color:#667085;line-height:1.7}
  .kpi{display:flex;gap:10px;margin:14px 0}.kpi div{border:1px solid #e3e8f0;border-radius:8px;padding:10px 14px;font-size:12px;color:#667085;min-width:80px}.kpi b{display:block;font-size:20px;color:#1b2333}
  table{width:100%;border-collapse:collapse;font-size:12px}th,td{border-bottom:1px solid #eef1f6;padding:7px 8px;text-align:left;vertical-align:top}th{background:#f8fafc;color:#667085;font-weight:600}
  .n{text-align:right;white-space:nowrap}.s{font-size:11px;color:#8a94a6}.own{color:#1e61f0}.comp{color:#e0592a}tr.own td{background:#f3f7ff}tr.competitor td{background:#fff6f2}
  .ad{font-size:10px;border:1px solid #c0262d;color:#c0262d;border-radius:4px;padding:0 4px}.shot{max-width:100%;border:1px solid #e3e8f0;margin-top:8px;max-height:900px;object-fit:cover;object-position:top}
  details{margin-top:14px}summary{cursor:pointer;font-size:13px;color:#1e61f0}</style>
  <header><h1>Playwright 수집 테스트 리포트</h1><p>실행 ${new Date(run.startedAt).toLocaleString('ko-KR')} · 실제 브라우저(Chromium)로 공개 페이지를 열어 수집한 결과입니다. 임의로 만든 데이터는 없습니다.</p></header>
  ${pages}</html>`;
}
