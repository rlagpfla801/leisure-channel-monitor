/**
 * PC 버전 → 웹 버전 자동 전송
 * 설정: local-data/web-sync.json { url, token, includeSales } (화면의 [가격 수집 설정 > 웹 공유]에서 입력)
 * 수집·판매 파일 업로드가 끝날 때마다 전체 데이터를 압축해서 웹으로 보냅니다.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { DATA_DIR, readDb } from './exposure/store';
import { readPw } from './pricewatch/store';
import { readSales } from './sales/store';
import type { Snapshot } from './snapshot';

const FILE = path.join(DATA_DIR, 'web-sync.json');
export const DEFAULT_WEB_URL = 'https://leisure-channel-monitor-f9ia.vercel.app';

export interface WebSyncConfig { url: string; token: string; includeSales: boolean; last?: { at: string; ok: boolean; message: string; bytes?: number } }

export async function readSyncConfig(): Promise<WebSyncConfig> {
  try { return { url: DEFAULT_WEB_URL, token: '', includeSales: true, ...JSON.parse(await fs.readFile(FILE, 'utf8')) }; }
  catch { return { url: DEFAULT_WEB_URL, token: '', includeSales: true }; }
}
export async function writeSyncConfig(c: WebSyncConfig) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(c, null, 2));
}

export async function buildSnapshot(includeSales: boolean): Promise<Snapshot> {
  const [exposure, price, sales] = await Promise.all([readDb(), readPw(), includeSales ? readSales() : Promise.resolve(null)]);
  let settings: Snapshot['settings'] = null;
  try { const { getSettings } = await import('./store'); const s = await getSettings(); settings = { facilities: s.facilities, competitorFacilities: s.competitorFacilities }; } catch { /* 무시 */ }
  // 전송 크기를 줄이기 위해 최근 기록만 (화면 이력에는 충분)
  return {
    version: 1, syncedAt: new Date().toISOString(),
    exposure: { ...exposure, runs: exposure.runs.slice(0, 45) },
    price: { ...price, runs: price.runs.slice(0, 45) },
    sales, settings,
  };
}

/** 웹으로 보내기. 설정이 없으면 아무것도 하지 않음 */
export async function pushToWeb(reason: string): Promise<WebSyncConfig['last'] | null> {
  const c = await readSyncConfig();
  if (!c.token || !c.url) return null;
  let last: NonNullable<WebSyncConfig['last']>;
  try {
    const gz = gzipSync(Buffer.from(JSON.stringify(await buildSnapshot(c.includeSales))));
    const res = await fetch(`${c.url.replace(/\/$/, '')}/api/sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'x-sync-token': c.token }, body: new Uint8Array(gz),
      signal: AbortSignal.timeout(60_000),
    });
    const j = await res.json().catch(() => ({}));
    last = res.ok ? { at: new Date().toISOString(), ok: true, message: `웹 반영 완료 (${reason})`, bytes: gz.length } : { at: new Date().toISOString(), ok: false, message: j.error || `웹 반영 실패 (HTTP ${res.status})` };
  } catch (e) {
    last = { at: new Date().toISOString(), ok: false, message: `웹 반영 실패: ${(e as Error).message}` };
  }
  await writeSyncConfig({ ...c, last });
  return last;
}
