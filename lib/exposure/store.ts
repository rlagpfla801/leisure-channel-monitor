/**
 * 로컬 JSON 저장소 (local-data/exposure-db.json)
 * PC에서 홈페이지를 실행할 때 사용합니다. 외부 DB·API 키가 필요 없습니다.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import type { CollectRun, Exposure, ExposureDb, Keywords, PageRun, ProductFilter, WatchTarget } from './types';

export const DATA_DIR = path.join(process.cwd(), 'local-data');
export const SHOT_DIR = path.join(DATA_DIR, 'shots');
const DB_FILE = path.join(DATA_DIR, 'exposure-db.json');

export const DEFAULT_KEYWORDS: Keywords = {
  own: ['소노', '비발디파크', '오션월드', '스노위랜드', '삼악산 케이블카', '오션어드벤처', '오션플레이'],
  competitor: ['휘닉스파크', '용평리조트', '엘리시안강촌', '웰리힐리파크', '캐리비안베이', '하이원리조트', '롯데워터파크'],
};

export const DEFAULT_FILTER: ProductFilter = {
  enabled: true,
  strict: false,
  include: ['입장권', '이용권', '종일권', '오후권', '야간권', '자유이용권', '리프트', '시즌권', '탑승권', '티켓', '패스', '관람권', '할인권', '왕복권'],
  exclude: ['객실', '숙박', '숙소', '1박', '2박', '3박', '투숙', '체크인', '조식', '룸', '스위트', '디럭스', '스탠다드', '콘도', '펜션', '호캉스', '스테이', '소노벨', '소노캄', '소노펠리체', '소노문', '빌라'],
};

/** collector/classify.mjs 의 passesFilter 와 같은 규칙 (저장된 노출에 즉시 재적용할 때 사용) */
export function passesFilter(name: string | null, f: ProductFilter): boolean {
  if (!f.enabled) return true;
  const n = (name ?? '').replace(/\s+/g, '');
  if (f.exclude.some((w) => w && n.includes(w.replace(/\s+/g, '')))) return false;
  if (f.strict && !f.include.some((w) => w && n.includes(w.replace(/\s+/g, '')))) return false;
  return true;
}

const now = () => new Date().toISOString();
const DEFAULT_TARGETS: WatchTarget[] = [
  { id: 't-gmarket-main', channel: 'G마켓', label: 'G마켓 메인', url: 'https://www.gmarket.co.kr/', pageType: '메인', enabled: true, createdAt: now() },
  { id: 't-gmarket-tour', channel: 'G마켓', label: 'G마켓 여행', url: 'https://gtour.gmarket.co.kr/', pageType: '여행', enabled: true, createdAt: now() },
  { id: 't-gmarket-flash', channel: 'G마켓', label: 'G마켓 플래시세일', url: 'https://www.gmarket.co.kr/n/flashsale', pageType: '특가', enabled: true, createdAt: now() },
];

/** Vercel 등 서버리스에서는 브라우저 수집·로컬 저장이 불가 → 로컬 전용 */
export const isLocalRuntime = () => !process.env.VERCEL;

let lock: Promise<unknown> = Promise.resolve();

export async function readDb(): Promise<ExposureDb> {
  try {
    const db = JSON.parse(await fs.readFile(DB_FILE, 'utf8')) as ExposureDb;
    db.keywords ??= DEFAULT_KEYWORDS;
    db.filter ??= DEFAULT_FILTER;
    return db;
  } catch {
    return { version: 1, targets: DEFAULT_TARGETS, keywords: DEFAULT_KEYWORDS, filter: DEFAULT_FILTER, runs: [], exposures: [] };
  }
}

export async function writeDb(db: ExposureDb) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(db, null, 1), 'utf8');
  await fs.rename(tmp, DB_FILE);
}

/** 읽기-수정-쓰기를 순서대로 처리 */
export function updateDb<T>(fn: (db: ExposureDb) => T | Promise<T>): Promise<T> {
  const next = lock.then(async () => {
    const db = await readDb();
    const out = await fn(db);
    await writeDb(db);
    return out;
  });
  lock = next.catch(() => {});
  return next;
}

const itemId = (it: { url: string | null; name: string | null }) => {
  if (it.url) {
    try {
      const u = new URL(it.url);
      const code = u.searchParams.get('goodscode') ?? u.searchParams.get('GoodsCode') ?? u.searchParams.get('goodsCode');
      if (code) return `${u.hostname}#${code}`;
      return u.hostname + u.pathname;
    } catch { /* noop */ }
  }
  return `name#${(it.name ?? '').replace(/\s+/g, '')}`;
};

/**
 * 수집 결과 반영: 신규 노출, 노출 종료, 순서 변동 감지
 *  - 페이지 수집이 '성공'했을 때만 기존 노출을 종료 처리 (실패·차단 시 판단 보류)
 */
export function applyRun(db: ExposureDb, run: CollectRun) {
  for (const e of db.exposures) e.newInLastRun = false;
  for (const p of run.pages) {
    const seen = new Set<string>();
    for (const it of p.items) {
      const key = `${p.targetId}|${itemId(it)}`;
      seen.add(key);
      const ex = db.exposures.find((e) => e.key === key);
      if (ex) {
        Object.assign(ex, {
          side: it.side, keyword: it.keyword, name: it.name, brand: it.brand, url: it.url, section: it.section,
          prevPositionOnPage: ex.active ? ex.positionOnPage : null,
          positionInSection: it.positionInSection, positionOnPage: it.positionOnPage, price: it.price, discountRate: it.discountRate,
          isAd: it.isAd, lastSeen: p.finishedAt, newInLastRun: !ex.active, active: true, endedAt: null, label: p.label, pageType: p.pageType,
        } satisfies Partial<Exposure>);
      } else {
        db.exposures.push({
          key, targetId: p.targetId, channel: p.channel, label: p.label, pageType: p.pageType, side: it.side, keyword: it.keyword,
          name: it.name, brand: it.brand, url: it.url, section: it.section, positionInSection: it.positionInSection,
          positionOnPage: it.positionOnPage, prevPositionOnPage: null, price: it.price, discountRate: it.discountRate, isAd: it.isAd,
          firstSeen: p.finishedAt, lastSeen: p.finishedAt, active: true, endedAt: null, newInLastRun: true,
        });
      }
    }
    if (p.status === 'success' || p.status === 'no_products') {
      for (const e of db.exposures) {
        if (e.targetId === p.targetId && e.active && !seen.has(e.key)) { e.active = false; e.endedAt = p.finishedAt; }
      }
    }
  }
  db.runs.unshift(run);
  db.runs = db.runs.slice(0, 400);
}

export type { PageRun };
