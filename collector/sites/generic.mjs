/**
 * 범용 상품 노출 추출기 (브라우저 안에서 실행)
 *
 * 사이트마다 HTML 구조가 달라서, 특정 클래스명에 의존하지 않고
 *  - 상품 상세로 가는 링크(사이트별 패턴)를 찾고
 *  - 링크를 감싼 '상품 카드'(가격 텍스트를 포함한 가장 가까운 상위 요소)를 잡은 뒤
 *  - 카드 위쪽에서 가장 가까운 섹션 제목을 '노출 구좌명'으로 사용합니다.
 * 사이트 전용 모듈은 productLink / sectionTitle 등을 덮어써서 정확도를 높입니다.
 */
export const generic = {
  id: 'generic',
  name: '기타 사이트',
  match: () => true,
  /** 상품 상세 링크 판별 (정규식 문자열, 브라우저로 전달) */
  productLinkPattern: '(item|goods|product|products|deal)[/?=]',
  /** 광고 표시 텍스트 */
  adPattern: '(^|\\s)(AD|광고|Sponsored)(\\s|$)',
};

/** page.evaluate 로 실행되는 함수: 직렬화 가능한 값만 반환 */
export function extractInPage(opts) {
  const linkRe = new RegExp(opts.productLinkPattern, 'i');
  const adRe = new RegExp(opts.adPattern, 'i');
  const priceRe = /(\d{1,3}(?:,\d{3})+|\d{3,7})\s*원/;
  const pctRe = /(\d{1,2})\s*%/;
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 20 && r.height > 20 && cs.visibility !== 'hidden' && cs.display !== 'none'; };

  // 1) 상품 링크 → 상품 카드
  const cards = new Map();
  for (const a of document.querySelectorAll('a[href]')) {
    const href = a.href;
    if (!linkRe.test(href)) continue;
    let el = a, card = null;
    for (let d = 0; d < 7 && el && el !== document.body; d++, el = el.parentElement) {
      const t = el.innerText || '';
      if (t.length > 600) break;
      if (priceRe.test(t)) { card = el; break; }
    }
    card = card || a;
    if (!visible(card)) continue;
    if (!cards.has(card)) cards.set(card, href);
  }
  // 바깥 카드가 안쪽 카드를 포함하면 안쪽만 유지
  const list = [...cards.keys()].filter((c) => ![...cards.keys()].some((o) => o !== c && c.contains(o)));

  // 2) 섹션 제목(노출 구좌명) 찾기
  const headingSel = 'h1,h2,h3,h4,[class*="title" i],[class*="tit" i],[class*="heading" i],[aria-label]';
  function sectionOf(card) {
    let el = card.parentElement;
    for (let d = 0; d < 12 && el && el !== document.body; d++, el = el.parentElement) {
      const hs = [...el.querySelectorAll(headingSel)].filter((h) => !h.contains(card) && !card.contains(h) && h.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING);
      for (let i = hs.length - 1; i >= 0; i--) {
        const t = clean(hs[i].innerText || hs[i].getAttribute('aria-label'));
        if (t && t.length >= 2 && t.length <= 40 && !priceRe.test(t) && !list.some((c) => c.contains(hs[i]))) {
          return { title: t, el: el };
        }
      }
      const label = clean(el.getAttribute('aria-label') || '');
      if (label && label.length <= 40) return { title: label, el };
    }
    return { title: '(구좌명 확인 불가)', el: null };
  }

  // 3) 카드에서 항목 추출
  const out = [];
  const sectionOrder = new Map();
  list.forEach((card, idx) => {
    const text = card.innerText || '';
    // 인라인 요소가 한 줄로 붙는 경우가 많아, 줄 대신 '가장 안쪽 요소'의 텍스트 조각을 기준으로 읽습니다
    const leaves = [...card.querySelectorAll('*')].filter((e) => !e.children.length).map((e) => clean(e.innerText || e.textContent)).filter(Boolean);
    const pieces = leaves.length ? leaves : text.split('\n').map(clean).filter(Boolean);
    const prices = [...text.matchAll(new RegExp(priceRe.source, 'g'))].map((m) => Number(m[1].replace(/,/g, ''))).filter((n) => n >= 100);
    // 판매가 = 카드 안 가격 중 가장 작은 값(할인가), 정가 = 가장 큰 값
    const price = prices.length ? Math.min(...prices) : null;
    const original = prices.length > 1 ? Math.max(...prices) : null;
    const pct = (text.match(pctRe) || [])[1];
    const brandEl = card.querySelector('[class*="brand" i],[class*="seller" i],[class*="shop" i],[class*="store" i]');
    const brand = brandEl ? clean(brandEl.innerText).slice(0, 40) : null;
    const titleEl = card.querySelector('[class*="title" i],[class*="name" i],[class*="tit" i]');
    const titleText = titleEl && !priceRe.test(titleEl.innerText) ? clean(titleEl.innerText) : null;
    const nameCand = pieces.filter((l) => !priceRe.test(l) && !pctRe.test(l) && l.length >= 6 && l !== brand && !adRe.test(l));
    const imgAlt = card.querySelector('img[alt]')?.getAttribute('alt');
    const name = (titleText && titleText.length >= 4 ? titleText : null) || nameCand.sort((a, b) => b.length - a.length)[0] || (imgAlt && imgAlt.length > 3 ? clean(imgAlt) : null) || null;
    const isAd = pieces.some((l) => /^(AD|광고|Sponsored|파워클릭)$/i.test(l)) || adRe.test(text) || /(^|[\s_-])ad([\s_-]|$)/i.test(String(card.className || ''));
    const sec = sectionOf(card);
    const key = sec.title;
    const n = (sectionOrder.get(key) || 0) + 1;
    sectionOrder.set(key, n);
    const r = card.getBoundingClientRect();
    out.push({
      section: sec.title,
      positionInSection: n,
      positionOnPage: idx + 1,
      name,
      brand: brand || ((name || '').match(/^\[([^\]]{2,20})\]/) || [])[1] || null,
      price,
      originalPrice: original && price && original > price ? original : null,
      discountRate: pct ? Number(pct) : (original && price && original > price ? Math.round((1 - price / original) * 100) : null),
      url: cards.get(card),
      isAd,
      top: Math.round(r.top + window.scrollY),
      left: Math.round(r.left + window.scrollX),
      rawText: pieces.slice(0, 10).join(' | ').slice(0, 300),
    });
  });
  return out;
}
