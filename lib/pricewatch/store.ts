/** 등록 링크 판매가 저장소: local-data/price-links.json (PC 전용) */
import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from '../exposure/store';
import type { PriceWatchDb } from './types';

const FILE = path.join(DATA_DIR, 'price-links.json');
const MAX_RUNS = 90;

export async function readPw(): Promise<PriceWatchDb> {
  if (process.env.VERCEL) { const { getSnapshot } = await import('../snapshot'); return (await getSnapshot())?.price ?? { version: 1, links: [], runs: [] }; }
  try { return JSON.parse(await fs.readFile(FILE, 'utf8')) as PriceWatchDb; } catch { return { version: 1, links: [], runs: [] }; }
}

let lock: Promise<unknown> = Promise.resolve();
export function updatePw<T>(fn: (db: PriceWatchDb) => T | Promise<T>): Promise<T> {
  const next = lock.then(async () => {
    const db = await readPw();
    const r = await fn(db);
    db.runs = db.runs.slice(0, MAX_RUNS);
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(FILE + '.tmp', JSON.stringify(db));
    await fs.rename(FILE + '.tmp', FILE);
    return r;
  });
  lock = next.catch(() => {});
  return next;
}

export const channelOfUrl = (url: string) => {
  const h = new URL(url).hostname;
  if (/yanolja\.com$/.test(h)) return '야놀자';
  if (/lotteon\.com$/.test(h)) return '롯데ON';
  if (/coupang\.com$/.test(h)) return '쿠팡';
  if (/(map|place|booking)\.naver\.com$|^naver\.me$/.test(h)) return '네이버플레이스';
  if (/gmarket\.co\.kr$/.test(h)) return 'G마켓';
  if (/naver\.com$/.test(h)) return '네이버쇼핑';
  if (/11st\.co\.kr$/.test(h)) return '11번가';
  if (/auction\.co\.kr$/.test(h)) return '옥션';
  if (/(interpark|nol)\./.test(h)) return '인터파크(NOL)';
  if (/yeogi\.com$/.test(h)) return '여기어때';
  return h.replace(/^www\./, '');
};
