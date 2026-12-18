/**
 * 판매 페이지 확인 (공개 상품 페이지 1회 조회)
 *
 * 검색 결과에 G마켓·11번가 등 판매 페이지 링크가 있으면, 그 페이지를 한 번만 열어
 * 페이지가 스스로 공개하는 구조화 데이터(JSON-LD Product, og/product 메타 태그)에서
 * 실제 상품명·판매가·대표 이미지를 읽습니다.
 *
 * 원칙
 *  - robots.txt 가 허용하는 경로만 조회 (확인 못 하면 조회하지 않음)
 *  - 로그인·쿠키·캡차가 필요한 페이지는 열지 않음 (응답이 로그인 페이지면 실패 처리)
 *  - 검색 1회당 최대 MAX_PAGES 페이지, 사이트당 동시 2건, 짧은 타임아웃
 */
const UA = 'LeisureMonitorBot/1.0 (+https://leisure-channel-monitor-f9ia.vercel.app)';
const UA_TOKEN = 'leisuremonitorbot';
export const MAX_PAGES = 40;
const TIMEOUT_MS = 6000;
const MAX_BYTES = 1_500_000;

export type Verification = 'page' | 'robots_blocked' | 'no_data' | 'failed' | 'snippet';

export interface PageInfo {
  title?: string;
  price?: number;
  originalPrice?: number;
  image?: string;
  soldOut?: boolean;
}

async function timedFetch(url: string, ms = TIMEOUT_MS) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    return await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' }, redirect: 'follow', signal: ac.signal, cache: 'no-store' });
  } finally {
    clearTimeout(t);
  }
}

// ── robots.txt ────────────────────────────────────────────
type Rules = { allow: string[]; disallow: string[] } | 'deny-all' | 'allow-all';
const robotsCache = new Map<string, Promise<Rules>>();

export function parseRobots(txt: string): Rules {
  const groups: { agents: string[]; allow: string[]; disallow: string[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], allow: [], disallow: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'allow' && val) cur.allow.push(val);
    if (key === 'disallow' && val) cur.disallow.push(val);
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && UA_TOKEN.includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  if (!chosen.length) return 'allow-all';
  return { allow: chosen.flatMap((g) => g.allow), disallow: chosen.flatMap((g) => g.disallow) };
}

const toRe = (p: string) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));

export function robotsAllows(rules: Rules, pathAndQuery: string): boolean {
  if (rules === 'allow-all') return true;
  if (rules === 'deny-all') return false;
  // 가장 긴 일치 규칙 우선, 같으면 Allow 우선 (Google/RFC 9309 방식)
  let best = { len: -1, allow: true };
  for (const a of rules.allow) if (toRe(a).test(pathAndQuery) && a.length >= best.len) best = { len: a.length, allow: true };
  for (const d of rules.disallow) if (toRe(d).test(pathAndQuery) && d.length > best.len) best = { len: d.length, allow: false };
  return best.allow;
}

async function rulesFor(origin: string): Promise<Rules> {
  if (!robotsCache.has(origin)) {
    robotsCache.set(origin, (async () => {
      try {
        const res = await timedFetch(`${origin}/robots.txt`, 4000);
        if (res.status >= 400 && res.status < 500) return 'allow-all' as Rules; // robots.txt 없음 = 제한 없음 (RFC 9309)
        if (!res.ok) return 'deny-all' as Rules;
        return parseRobots(await res.text());
      } catch {
        return 'deny-all' as Rules; // 확인 불가 → 조회하지 않음
      }
    })());
  }
  return robotsCache.get(origin)!;
}

export async function isAllowed(url: string): Promise<boolean> {
  const u = new URL(url);
  return robotsAllows(await rulesFor(u.origin), u.pathname + u.search);
}

// ── 페이지 파싱 ────────────────────────────────────────────
const num = (v: unknown): number | undefined => {
  const n = Number(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n >= 100 && n <= 10_000_000 ? Math.round(n) : undefined;
};
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

function meta(html: string, name: string): string | undefined {
  const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${name}["']`, 'i');
  const m = html.match(re1) ?? html.match(re2);
  return m ? decode(m[1]) : undefined;
}

function findProducts(node: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(node)) node.forEach((n) => findProducts(n, out));
  else if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>;
    const t = o['@type'];
    if (t === 'Product' || (Array.isArray(t) && t.includes('Product'))) out.push(o);
    if (o['@graph']) findProducts(o['@graph'], out);
  }
  return out;
}

export function parseProductPage(html: string): PageInfo {
  const info: PageInfo = {};
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const p = findProducts(JSON.parse(m[1].trim()))[0];
      if (!p) continue;
      info.title ??= typeof p.name === 'string' ? decode(p.name) : undefined;
      const img = Array.isArray(p.image) ? p.image[0] : p.image;
      info.image ??= typeof img === 'string' ? img : (img as { url?: string } | undefined)?.url;
      const offers = (Array.isArray(p.offers) ? p.offers : [p.offers]).filter(Boolean) as Record<string, unknown>[];
      const prices = offers.map((o) => num(o.price) ?? num(o.lowPrice)).filter((x): x is number => x != null);
      if (prices.length) info.price ??= Math.min(...prices);
      if (offers.length && offers.every((o) => /OutOfStock|SoldOut|Discontinued/i.test(String(o.availability ?? '')))) info.soldOut = true;
    } catch { /* 잘못된 JSON-LD 무시 */ }
  }
  info.title ??= meta(html, 'og:title') ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim();
  info.image ??= meta(html, 'og:image');
  info.price ??= num(meta(html, 'product:price:amount')) ?? num(meta(html, 'og:price:amount')) ?? num(meta(html, 'product:sale_price:amount')) ?? num(meta(html, 'price'));
  const orig = num(meta(html, 'product:original_price:amount')) ?? num(meta(html, 'og:original_price:amount'));
  if (orig && info.price && orig > info.price) info.originalPrice = orig;
  if (/availability["']?\s*content=["'](?:oos|out of stock)/i.test(html)) info.soldOut = true;
  return info;
}

const looksLikeLogin = (url: string, html: string) => /login|signin|auth/i.test(new URL(url).pathname) || /type=["']password["']/i.test(html) || /captcha/i.test(html.slice(0, 20000));

/** 판매 페이지 1건 확인 */
export async function verifyProductPage(url: string): Promise<{ result: Verification; info?: PageInfo }> {
  try {
    if (!(await isAllowed(url))) return { result: 'robots_blocked' };
    const res = await timedFetch(url);
    if (!res.ok) return { result: 'failed' };
    if (res.url && res.url !== url && !(await isAllowed(res.url))) return { result: 'robots_blocked' };
    if (!/html/i.test(res.headers.get('content-type') ?? 'text/html')) return { result: 'failed' };
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf.byteLength > MAX_BYTES ? buf.slice(0, MAX_BYTES) : buf);
    const head = new TextDecoder('latin1').decode(bytes.slice(0, 4000));
    const charset = (res.headers.get('content-type')?.match(/charset=([\w-]+)/i)?.[1] ?? head.match(/charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8').toLowerCase();
    let html: string;
    try { html = new TextDecoder(charset).decode(bytes); } catch { html = new TextDecoder().decode(bytes); }
    if (looksLikeLogin(res.url || url, html)) return { result: 'failed' };
    const info = parseProductPage(html);
    if (!info.price) return { result: 'no_data', info };
    return { result: 'page', info };
  } catch {
    return { result: 'failed' };
  }
}

/** 동시성 제한 실행 */
export async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}
