/**
 * 등록 링크 판매가 확인 (Playwright)
 *  - 사용자가 등록한 상품·목록 링크를 비로그인 새 브라우저로 열어, 화면에 노출된 판매가를 읽습니다.
 *  - 가격 찾는 순서: ① 구조화 정보(JSON-LD Product/Offer) ② 메타태그(product:price) ③ 화면에 크게 보이는 가격
 *    목록 페이지(검색결과·특가 코너)는 상품 카드별로 가격을 읽고 등록한 시설명이 들어간 상품만 남깁니다.
 *  - 접근 제한·보안 확인 화면이면 우회하지 않고 중단합니다. 가격을 못 찾으면 '가격 미확인'으로 두고 값을 만들지 않습니다.
 */
import path from 'node:path';
import { checkRobots } from './robots.mjs';
import { BLOCK_TEXT, autoScroll } from './collect.mjs';
import { extractInPage, siteFor } from './sites/index.mjs';

/** 상세 페이지 가격 (브라우저 안에서 실행) */
export function extractDetail() {
  const num = (v) => { if (v == null) return null; const n = Number(String(v).replace(/[^\d.]/g, '')); return Number.isFinite(n) && n >= 1000 && n < 10000000 ? Math.round(n) : null; };
  const out = { name: null, price: null, originalPrice: null, discountRate: null, basis: null, offers: [] };
  // ① JSON-LD
  const walk = (o, acc) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x, acc)); return; }
    const t = [].concat(o['@type'] || []).join(',');
    if (/Product|Event|TouristAttraction|Offer/i.test(t)) acc.push(o);
    if (o['@graph']) walk(o['@graph'], acc);
    if (o.offers) walk(o.offers, acc);
  };
  const nodes = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) { try { walk(JSON.parse(s.textContent || ''), nodes); } catch { /* 무시 */ } }
  for (const n of nodes) {
    const t = [].concat(n['@type'] || []).join(',');
    if (/Product|Event|TouristAttraction/i.test(t) && n.name && !out.name) out.name = String(n.name);
    const p = num(n.price ?? n.lowPrice ?? n.offers?.price ?? n.offers?.lowPrice);
    if (p) out.offers.push({ name: n.name ? String(n.name) : null, price: p });
  }
  if (out.offers.length) { out.price = Math.min(...out.offers.map((o) => o.price)); out.basis = '페이지 구조화 정보(JSON-LD)'; }
  // ② 메타태그
  if (!out.price) {
    const m = document.querySelector('meta[property="product:price:amount"],meta[property="og:price:amount"],meta[itemprop="price"],[itemprop="price"][content]');
    const p = num(m?.getAttribute('content'));
    if (p) { out.price = p; out.basis = '페이지 메타 정보'; }
    const sale = num(document.querySelector('meta[property="product:sale_price:amount"]')?.getAttribute('content'));
    if (sale && (!out.price || sale < out.price)) { out.originalPrice = out.price; out.price = sale; out.basis = '페이지 메타 정보'; }
  }
  out.name = out.name || document.querySelector('meta[property="og:title"]')?.getAttribute('content') || document.querySelector('h1,h2')?.textContent?.trim() || document.title || null;
  // ③ 화면에 크게 보이는 가격 (첫 화면 1,400px 안)
  const vis = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const txt = node.textContent.replace(/\s+/g, ' ').trim();
    if (!txt || txt.length > 30 || !/\d{1,3}(,\d{3})+|\d{4,}/.test(txt)) continue;
    const el = node.parentElement; if (!el) continue;
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!r.width || cs.visibility === 'hidden' || cs.display === 'none' || r.top + window.scrollY > 1400) continue;
    const near = (el.parentElement?.textContent || '').replace(/\s+/g, '');
    if (!/원|₩/.test(txt + near.slice(0, 60))) continue;
    if (/쿠폰|적립|배송|포인트|리뷰|후기|평점|판매량|명/.test(near.slice(0, 40)) && !/원/.test(txt)) continue;
    const p = num(txt.match(/\d{1,3}(,\d{3})+|\d{4,}/)[0]);
    if (!p) continue;
    const struck = /line-through/.test(cs.textDecorationLine || cs.textDecoration) || !!el.closest('del,s,strike');
    vis.push({ p, size: parseFloat(cs.fontSize) || 0, weight: parseInt(cs.fontWeight) || 400, struck, top: r.top + window.scrollY });
  }
  const main = vis.filter((v) => !v.struck).sort((a, b) => b.size - a.size || b.weight - a.weight || a.top - b.top)[0];
  if (!out.price && main) { out.price = main.p; out.basis = '화면에 표시된 가격'; }
  if (out.price && !out.originalPrice) {
    const orig = vis.filter((v) => v.struck && v.p > out.price).sort((a, b) => Math.abs(a.top - (main?.top ?? 0)) - Math.abs(b.top - (main?.top ?? 0)))[0];
    if (orig) out.originalPrice = orig.p;
  }
  if (out.price && out.originalPrice && out.originalPrice > out.price) out.discountRate = Math.round((1 - out.price / out.originalPrice) * 100);
  // 목록 페이지의 JSON-LD(여러 상품)는 상세 가격으로 보지 않음
  out.structured = out.basis !== '화면에 표시된 가격' && !!out.price && new Set(out.offers.map((o) => o.name)).size <= 3;
  return out;
}

const tokens = (s) => String(s || '').split(/[\s·,/()]+/).map((w) => w.trim()).filter((w) => w.length >= 2);
const nameHits = (name, facility) => { const n = String(name || '').replace(/\s+/g, ''); return tokens(facility).some((w) => n.includes(w)); };

/**
 * @param {import('playwright').Browser} browser
 * @param {{ url: string, label: string, facility: string }} link
 * @param {{ outDir: string, passesFilter?: (name:string)=>boolean }} opts
 */
export async function collectPrice(browser, link, { outDir, passesFilter = () => true }) {
  const startedAt = new Date().toISOString();
  const robots = await checkRobots(link.url);
  const base = { startedAt, robots, mode: '비로그인 새 브라우저' };
  const context = await browser.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const slug = 'price_' + new URL(link.url).hostname.replace(/\W+/g, '_') + '_' + Date.now();
  const done = (o) => ({ ...base, ...o, finishedAt: new Date().toISOString() });
  try {
    let res;
    try { res = await page.goto(link.url, { waitUntil: 'domcontentloaded', timeout: 30000 }); }
    catch (e) { return done({ status: 'failed', reason: `페이지 열기 실패: ${e.message.split('\n')[0]}`, items: [] }); }
    const httpStatus = res?.status() ?? null;
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const title = await page.title().catch(() => '');
    const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 1500) ?? '').catch(() => '');
    const shotPath = path.join(outDir, `${slug}.jpg`);
    const shot = async () => { await page.screenshot({ path: shotPath, type: 'jpeg', quality: 60 }).catch(() => {}); return path.basename(shotPath); };
    if (httpStatus && (httpStatus === 403 || httpStatus === 429 || httpStatus >= 500)) return done({ httpStatus, status: 'blocked', reason: `사이트가 접근을 거부함 (HTTP ${httpStatus}) – 우회하지 않고 중단`, screenshot: await shot(), items: [] });
    if (BLOCK_TEXT.test(title) || BLOCK_TEXT.test(bodyText)) return done({ httpStatus, status: 'blocked', reason: '접근 제한·보안 확인 화면이 표시됨 – 우회하지 않고 중단', screenshot: await shot(), items: [] });

    // 모든 프레임에서 상세 가격 확인 (네이버플레이스처럼 본문이 iframe 안에 있는 경우)
    const details = [];
    for (const f of page.frames()) { const d = await f.evaluate(extractDetail).catch(() => null); if (d?.price) details.push({ ...d, frame: f === page.mainFrame() ? 'main' : 'iframe' }); }
    const detail = details.sort((a, b) => Number(b.structured) - Number(a.structured))[0] ?? null;

    // 목록형 상품 카드
    const site = siteFor(link.url);
    await autoScroll(page, 15);
    let cards = [];
    for (const f of page.frames()) { const c = await f.evaluate(extractInPage, { productLinkPattern: site.productLinkPattern, adPattern: site.adPattern }).catch(() => []); cards = cards.concat(c); }
    const priced = cards.filter((c) => c.price != null);
    const screenshot = await shot();

    // 구조화 정보가 있으면 상세 페이지, 상품 카드가 3개 이상이면 목록 페이지, 아니면 화면 가격
    if (detail?.structured || (detail && priced.length < 3)) {
      if (!passesFilter(detail.name)) return done({ httpStatus, status: 'filtered', reason: `상품 유형 필터로 제외 (${detail.name})`, screenshot, items: [] });
      return done({ httpStatus, status: 'success', pageKind: 'detail', screenshot, items: [{ name: detail.name, price: detail.price, originalPrice: detail.originalPrice, discountRate: detail.discountRate, url: link.url, basis: detail.basis + (detail.frame === 'iframe' ? ' · 내부 프레임' : '') }] });
    }
    if (priced.length) {
      const mine = priced.filter((c) => nameHits(c.name, link.facility) && passesFilter(c.name));
      const items = mine.slice(0, 30).map((c) => ({ name: c.name, price: c.price, originalPrice: c.originalPrice, discountRate: c.discountRate, url: c.url, basis: `목록 상품 카드 · ${c.section && !/확인 불가/.test(c.section) ? c.section + ' ' : ''}${c.positionInSection}번째` }));
      return done({ httpStatus, status: items.length ? 'success' : 'no_match', pageKind: 'list', screenshot, totalCards: priced.length, items,
        reason: items.length ? null : `목록에서 가격이 보이는 상품 ${priced.length}개를 찾았지만 '${link.facility}' 상품은 없음` });
    }
    return done({ httpStatus, status: 'no_price', screenshot, items: [], reason: '페이지는 열렸지만 판매가를 찾지 못함 (날짜·옵션 선택 후 가격이 나오는 상품이거나 구조 확인 필요)' });
  } finally {
    await context.close();
  }
}
