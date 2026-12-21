/**
 * Playwright 기반 페이지 노출 수집
 *  - 실제 Chromium 브라우저로 공개 페이지를 열고, 스크롤로 지연 로딩 상품까지 띄운 뒤 상품 카드를 추출합니다.
 *  - 로그인하지 않은 새 브라우저(쿠키 없음)로 열기 때문에 개인화가 적은 '비로그인 기본 노출' 기준입니다.
 *  - 접근 제한(403/429, 차단 안내, 캡차)이 보이면 우회하지 않고 즉시 중단하고 사유를 기록합니다.
 *  - 상품을 못 찾은 경우 '미발견', 페이지를 못 연 경우 '수집 실패'로 구분합니다.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { classify, DEFAULT_KEYWORDS, DEFAULT_FILTER, passesFilter } from './classify.mjs';
import { checkRobots } from './robots.mjs';
import { extractInPage, siteFor } from './sites/index.mjs';

export const BLOCK_TEXT = /접근이\s*(제한|차단)|비정상적인\s*(접근|요청)|access denied|forbidden|too many requests|captcha|자동입력\s*방지|보안\s*문자|robot check/i;

export async function launchBrowser({ headless = false } = {}) {
  const { chromium } = await import('playwright');
  // 수집용 Chromium이 없으면(회사망 등으로 설치 실패) PC에 깔린 Edge → Chrome 순서로 사용
  try { return await chromium.launch({ headless }); }
  catch (e) {
    for (const channel of ['msedge', 'chrome']) { try { return await chromium.launch({ headless, channel }); } catch { /* 다음 */ } }
    throw e;
  }
}

export async function autoScroll(page, maxSteps = 40) {
  let lastHeight = 0, stable = 0;
  for (let i = 0; i < maxSteps; i++) {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.85)));
    await page.waitForTimeout(700);
    const { y, h, vh } = await page.evaluate(() => ({ y: window.scrollY, h: document.body.scrollHeight, vh: window.innerHeight }));
    if (y + vh >= h - 5) { stable = h === lastHeight ? stable + 1 : 0; if (stable >= 2) break; }
    lastHeight = h;
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
}

/**
 * @param {import('playwright').Browser} browser
 * @param {{ url: string, label?: string }} target
 * @param {{ keywords?: {own:string[],competitor:string[]}, outDir: string }} opts
 */
export async function collectPage(browser, target, { keywords = DEFAULT_KEYWORDS, outDir, filter = null }) {
  const startedAt = new Date().toISOString();
  const site = siteFor(target.url);
  const base = { url: target.url, label: target.label ?? target.url, channel: site.name, startedAt, mode: '비로그인 새 브라우저' };
  const robots = await checkRobots(target.url);
  const context = await browser.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const slug = new URL(target.url).hostname.replace(/\W+/g, '_') + '_' + Date.now();
  try {
    let res;
    try {
      res = await page.goto(target.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    } catch (e) {
      return { ...base, robots, status: 'failed', reason: `페이지 열기 실패: ${e.message.split('\n')[0]}`, finishedAt: new Date().toISOString(), items: [] };
    }
    const httpStatus = res?.status() ?? null;
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    const title = await page.title().catch(() => '');
    const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 5000) ?? '').catch(() => '');
    if (httpStatus && (httpStatus === 403 || httpStatus === 429 || httpStatus >= 500)) {
      const shot = path.join(outDir, `${slug}_blocked.jpg`);
      await page.screenshot({ path: shot, type: 'jpeg', quality: 60 }).catch(() => {});
      return { ...base, robots, httpStatus, pageTitle: title, status: 'blocked', reason: `사이트가 접근을 거부함 (HTTP ${httpStatus}) – 우회하지 않고 중단`, screenshot: path.basename(shot), finishedAt: new Date().toISOString(), items: [] };
    }
    if (BLOCK_TEXT.test(title) || BLOCK_TEXT.test(bodyText.slice(0, 1500))) {
      const shot = path.join(outDir, `${slug}_blocked.jpg`);
      await page.screenshot({ path: shot, type: 'jpeg', quality: 60 }).catch(() => {});
      return { ...base, robots, httpStatus, pageTitle: title, status: 'blocked', reason: '접근 제한·보안 확인 화면이 표시됨 – 우회하지 않고 중단', screenshot: path.basename(shot), finishedAt: new Date().toISOString(), items: [] };
    }
    await autoScroll(page);
    const raw = await page.evaluate(extractInPage, { productLinkPattern: site.productLinkPattern, adPattern: site.adPattern });
    const shot = path.join(outDir, `${slug}.jpg`);
    const height = await page.evaluate(() => document.body.scrollHeight);
    await page.screenshot({ path: shot, type: 'jpeg', quality: 55, fullPage: height <= 16000, clip: height > 16000 ? { x: 0, y: 0, width: 1440, height: 16000 } : undefined }).catch(() => {});
    const items = raw.map((it) => {
      const c = classify({ name: it.name ?? '', brand: it.brand ?? '' }, keywords);
      // 필터 옵션을 준 경우(단독 테스트): 객실 등 제외 대상은 구분을 비우고 사유를 남김
      if (filter && c.side) { const f = passesFilter(it.name, filter); if (!f.pass) return { ...it, side: null, keyword: c.keyword, basis: `상품 유형 필터로 제외 (${f.reason})` }; }
      return { ...it, ...c };
    });
    return {
      ...base, robots, httpStatus, pageTitle: title,
      status: items.length ? 'success' : 'no_products',
      reason: items.length ? null : '페이지는 열렸지만 상품 카드를 찾지 못함 (사이트 구조 확인 필요)',
      screenshot: path.basename(shot),
      finishedAt: new Date().toISOString(),
      items,
    };
  } finally {
    await context.close();
  }
}

export async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
}
