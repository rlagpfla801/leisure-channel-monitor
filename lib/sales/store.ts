/**
 * 판매 실적 저장소: local-data/sales-db.json
 * 내부 매출 자료이므로 PC 안에만 저장합니다. GitHub·웹 배포판에는 올라가지 않습니다 (local-data 는 .gitignore).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from '../exposure/store';
import type { ExposureDb } from '../exposure/types';
import type { ExposureDay, SalesDb } from './types';

const FILE = path.join(DATA_DIR, 'sales-db.json');

export async function readSales(): Promise<SalesDb | null> {
  try { return JSON.parse(await fs.readFile(FILE, 'utf8')) as SalesDb; } catch { return null; }
}

export async function writeSales(db: SalesDb | null) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  if (!db) { await fs.rm(FILE, { force: true }); return; }
  const tmp = FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(db));
  await fs.rename(tmp, FILE);
}

/** 한국 시간 기준 날짜 */
export const kstDate = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);

/** 수집 이력 → 날짜·채널별 자사/경쟁사 노출 상품 수 (같은 날 여러 번 수집하면 최대값) */
export function exposureByDay(db: ExposureDb): ExposureDay[] {
  const m = new Map<string, ExposureDay>();
  for (const run of db.runs) {
    const date = kstDate(run.finishedAt);
    const perRun = new Map<string, ExposureDay>();
    for (const p of run.pages) {
      const k = `${date}|${p.channel}`;
      const r = perRun.get(k) ?? { date, channel: p.channel, ownItems: 0, compItems: 0, pages: 0, failedPages: 0 };
      if (p.status === 'success' || p.status === 'no_products') {
        r.pages++;
        r.ownItems += p.items.filter((i) => i.side === 'own').length;
        r.compItems += p.items.filter((i) => i.side === 'competitor').length;
      } else r.failedPages++;
      perRun.set(k, r);
    }
    for (const [k, r] of perRun) {
      const prev = m.get(k);
      if (!prev || r.pages > prev.pages || r.ownItems > prev.ownItems) m.set(k, prev ? { ...r, ownItems: Math.max(r.ownItems, prev.ownItems), compItems: Math.max(r.compItems, prev.compItems), pages: Math.max(r.pages, prev.pages) } : r);
    }
  }
  return [...m.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}
