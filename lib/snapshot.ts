/**
 * PC → 웹(Vercel) 데이터 공유
 *  - PC 버전이 수집·업로드 후 전체 데이터를 압축해 웹의 /api/sync 로 보냅니다 (SYNC_TOKEN 확인).
 *  - 웹은 Vercel Blob(비공개 저장소)에 한 파일로 보관하고, 화면은 그 최신본을 읽어 보여줍니다.
 *  - 판매 실적은 웹에서 팀 비밀번호(TEAM_PASSWORD)를 넣어야만 보입니다.
 */
import { gunzipSync } from 'node:zlib';
import type { ExposureDb } from './exposure/types';
import type { PriceWatchDb } from './pricewatch/types';
import type { SalesDb } from './sales/types';

export interface Snapshot {
  version: 1;
  syncedAt: string;
  exposure: ExposureDb;
  price: PriceWatchDb;
  sales: SalesDb | null;
  settings: { facilities: string[]; competitorFacilities: string[] } | null;
}

const PATH = 'sync/snapshot.json.gz';
const onWeb = () => !!process.env.VERCEL;
export const blobConfigured = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID || process.env.SNAPSHOT_FILE);
/** 테스트용: 저장소 대신 파일 사용 */
const FILE = () => process.env.SNAPSHOT_FILE;

const g = globalThis as unknown as { __snap?: { at: number; data: Snapshot | null } };

export async function getSnapshot(): Promise<Snapshot | null> {
  if (!onWeb() || !blobConfigured()) return null;
  if (g.__snap && Date.now() - g.__snap.at < 30_000) return g.__snap.data;
  let data: Snapshot | null = null;
  try {
    if (FILE()) { const fs = await import('node:fs/promises'); data = JSON.parse(gunzipSync(await fs.readFile(FILE()!)).toString('utf8')); g.__snap = { at: Date.now(), data }; return data; }
    const { get } = await import('@vercel/blob');
    let r = await get(PATH, { access: 'private', useCache: false }).catch(() => null);
    if (!r) r = await get(PATH, { access: 'public', useCache: false }).catch(() => null);
    if (r && r.statusCode === 200) {
      const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
      data = JSON.parse(gunzipSync(buf).toString('utf8')) as Snapshot;
    }
  } catch { data = null; }
  g.__snap = { at: Date.now(), data };
  return data;
}

export async function putSnapshot(gz: Buffer) {
  if (FILE()) { const fs = await import('node:fs/promises'); await fs.writeFile(FILE()!, gz); g.__snap = undefined; return; }
  const { put } = await import('@vercel/blob');
  const opts = { addRandomSuffix: false, allowOverwrite: true, contentType: 'application/gzip', cacheControlMaxAge: 60 } as const;
  try { await put(PATH, gz, { ...opts, access: 'private' }); }
  catch (e) {
    // 공개 전용 저장소인 경우 (주소는 외부에 노출하지 않음)
    if (/private|access/i.test((e as Error).message)) await put(PATH, gz, { ...opts, access: 'public' }); else throw e;
  }
  g.__snap = undefined;
}

export const checkTeamPassword = (given: string | null) => !!process.env.TEAM_PASSWORD && given === process.env.TEAM_PASSWORD;
