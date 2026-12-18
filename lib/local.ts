/**
 * PC(로컬) 실행 전용 설정
 *  - Vercel이 아닌 곳에서 실행하면 '로컬 모드': 샘플 데이터를 쓰지 않고, 데이터는 local-data/ 에 파일로 저장
 *  - API 키는 화면(가격 수집 설정)에서 입력 → local-data/api-keys.json 에 저장 (이 PC에만 보관)
 */
import fs from 'node:fs';
import path from 'node:path';

export const isLocal = () => !process.env.VERCEL;
export const LOCAL_DIR = path.join(process.cwd(), 'local-data');
const KEYS_FILE = path.join(LOCAL_DIR, 'api-keys.json');

/** 화면에서 입력할 수 있는 키 (값은 화면에 다시 표시하지 않음) */
export const LOCAL_KEY_NAMES = [
  'NAVER_API_HUB_CLIENT_ID', 'NAVER_API_HUB_CLIENT_SECRET',
  'ELEVENST_API_KEY', 'COUPANG_ACCESS_KEY', 'COUPANG_SECRET_KEY',
] as const;

const g = globalThis as unknown as { __localKeysLoaded?: boolean };

export function loadLocalKeys() {
  if (!isLocal() || g.__localKeysLoaded) return;
  g.__localKeysLoaded = true;
  try {
    const saved = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8')) as Record<string, string>;
    for (const k of LOCAL_KEY_NAMES) if (saved[k] && !process.env[k]) process.env[k] = saved[k];
  } catch { /* 저장된 키 없음 */ }
}

export function saveLocalKeys(input: Record<string, string>) {
  let saved: Record<string, string> = {};
  try { saved = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8')); } catch { /* noop */ }
  for (const k of LOCAL_KEY_NAMES) {
    if (!(k in input)) continue;
    const v = String(input[k] ?? '').trim();
    if (v) { saved[k] = v; process.env[k] = v; } else { delete saved[k]; delete process.env[k]; }
  }
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  fs.writeFileSync(KEYS_FILE, JSON.stringify(saved, null, 1), 'utf8');
  return LOCAL_KEY_NAMES.filter((k) => saved[k]);
}

export function localKeyStatus() {
  loadLocalKeys();
  return LOCAL_KEY_NAMES.map((k) => ({ name: k, set: Boolean(process.env[k]?.trim()) }));
}

export function readJson<T>(file: string): T | null {
  try { return JSON.parse(fs.readFileSync(path.join(LOCAL_DIR, file), 'utf8')) as T; } catch { return null; }
}
export function writeJson(file: string, data: unknown) {
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  const p = path.join(LOCAL_DIR, file);
  fs.writeFileSync(p + '.tmp', JSON.stringify(data), 'utf8');
  fs.renameSync(p + '.tmp', p);
}
