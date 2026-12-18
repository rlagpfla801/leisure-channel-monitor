/**
 * 데이터 저장소.
 *  - Supabase 환경변수가 있으면 PostgreSQL(Supabase)에 저장·조회
 *  - 없으면 서버 메모리 저장소(샘플 데이터 + 이번 실행 중 수집한 실데이터)로 동작
 *    ※ 메모리 저장소는 서버 재시작 시 초기화됩니다. 운영 시 반드시 Supabase를 연결하세요.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CHANNELS } from './channels';
import { DEFAULT_COMPETITORS, DEFAULT_FACILITIES, SAMPLE_HISTORY, SAMPLE_LISTINGS, SAMPLE_TARGETS } from './sample-data';
import type { Listing, MonitorSettings, PricePoint, SupplyTarget } from './types';
import { isLocal, readJson, writeJson } from './local';

/** PC 실행 시 경쟁시설 기본값 = 노출 모니터링 경쟁사 키워드 */
const LOCAL_COMPETITORS = ['휘닉스파크', '용평리조트', '엘리시안강촌', '웰리힐리파크', '캐리비안베이', '하이원리조트', '롯데워터파크'];

export const supabaseEnabled = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

let _sb: SupabaseClient | null = null;
function sb() {
  if (!_sb) _sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  return _sb;
}

// ── 메모리 저장소 ─────────────────────────────────────────
type Mem = { listings: Listing[]; history: PricePoint[]; targets: SupplyTarget[]; settings: MonitorSettings; lastRun?: string };
const g = globalThis as unknown as { __mem?: Mem };
const PRICE_FILE = 'price-db.json';
/** PC 실행: 샘플 없이 시작하고 local-data/price-db.json 에 저장 */
function persist() { if (isLocal() && g.__mem) writeJson(PRICE_FILE, g.__mem); }
function mem(): Mem {
  if (!g.__mem && isLocal()) {
    g.__mem = readJson<Mem>(PRICE_FILE) ?? {
      listings: [],
      history: [],
      targets: [...SAMPLE_TARGETS],
      settings: { facilities: DEFAULT_FACILITIES, competitorFacilities: LOCAL_COMPETITORS, enabledChannels: CHANNELS.map((c) => c.id), intervalHours: 24 },
    };
  }
  if (!g.__mem) {
    g.__mem = {
      listings: [...SAMPLE_LISTINGS],
      history: [...SAMPLE_HISTORY],
      targets: [...SAMPLE_TARGETS],
      settings: { facilities: DEFAULT_FACILITIES, competitorFacilities: DEFAULT_COMPETITORS, enabledChannels: CHANNELS.map((c) => c.id), intervalHours: 24 },
    };
  }
  return g.__mem;
}

// ── DB 행 <-> 도메인 변환 ──────────────────────────────────
const toRow = (l: Listing) => ({
  id: l.id, facility: l.facility, channel: l.channel, title: l.title, price: l.price, original_price: l.originalPrice ?? null,
  options: l.options, option_key: l.optionKey, usage_period: l.usagePeriod ?? null, conditions: l.conditions ?? null,
  image_url: l.imageUrl ?? null, url: l.url, seller: l.seller ?? null, collected_at: l.collectedAt, status: l.status,
  match_type: l.matchType, match_score: l.matchScore, origin: l.origin, external_id: l.externalId ?? null, dedup_key: l.dedupKey, verification: l.verification ?? null,
});
const fromRow = (r: any): Listing => ({
  id: r.id, facility: r.facility, channel: r.channel, title: r.title, price: r.price, originalPrice: r.original_price,
  options: r.options ?? {}, optionKey: r.option_key, usagePeriod: r.usage_period, conditions: r.conditions,
  imageUrl: r.image_url, url: r.url, seller: r.seller, collectedAt: r.collected_at, status: r.status,
  matchType: r.match_type, matchScore: r.match_score, origin: r.origin, externalId: r.external_id, dedupKey: r.dedup_key, verification: r.verification ?? null,
});

// ── 공개 API ──────────────────────────────────────────────
export async function getListings(): Promise<Listing[]> {
  if (!supabaseEnabled()) return mem().listings;
  const { data, error } = await sb().from('listings').select('*').order('collected_at', { ascending: false }).limit(5000);
  if (error) throw error;
  return (data ?? []).map(fromRow);
}

export async function getHistory(): Promise<PricePoint[]> {
  if (!supabaseEnabled()) return mem().history;
  const { data, error } = await sb().from('price_history').select('*').order('collected_at', { ascending: true }).limit(20000);
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ listingId: r.listing_id, facility: r.facility, channel: r.channel, optionKey: r.option_key, price: r.price, collectedAt: r.collected_at, origin: r.origin }));
}

/**
 * 수집 결과 저장: 상품 upsert + 가격 이력 1건 추가.
 * 이번 수집에서 발견되지 않은 기존 실데이터 상품은 '확인 불가'로 상태 변경.
 */
export async function saveResults(facility: string, results: Listing[]): Promise<void> {
  const points: PricePoint[] = results.map((l) => ({ listingId: l.id, facility: l.facility, channel: l.channel, optionKey: l.optionKey, price: l.price, collectedAt: l.collectedAt, origin: l.origin }));
  const ids = new Set(results.map((r) => r.id));
  if (!supabaseEnabled()) {
    const m = mem();
    m.listings = m.listings.map((l) => (l.facility === facility && l.origin === 'live' && !ids.has(l.id) ? { ...l, status: '확인 불가' } : l));
    for (const r of results) {
      const i = m.listings.findIndex((l) => l.id === r.id);
      if (i >= 0) m.listings[i] = r; else m.listings.unshift(r);
    }
    m.history.push(...points);
    persist();
    return;
  }
  if (results.length) {
    const { error } = await sb().from('listings').upsert(results.map(toRow), { onConflict: 'id' });
    if (error) throw error;
    const { error: e2 } = await sb().from('price_history').insert(points.map((p) => ({ listing_id: p.listingId, facility: p.facility, channel: p.channel, option_key: p.optionKey, price: p.price, collected_at: p.collectedAt, origin: p.origin })));
    if (e2) throw e2;
  }
  const stale = await sb().from('listings').select('id').eq('facility', facility).eq('origin', 'live').neq('status', '확인 불가');
  const staleIds = (stale.data ?? []).map((r: any) => r.id).filter((id: string) => !ids.has(id));
  if (staleIds.length) await sb().from('listings').update({ status: '확인 불가' }).in('id', staleIds);
}

const gr = globalThis as unknown as { __lastRun?: string };
export async function logRun(run: { facility: string; keyword: string; found: number; errors: string[] }) {
  gr.__lastRun = new Date().toISOString();
  if (!supabaseEnabled()) { mem().lastRun = gr.__lastRun; persist(); return; }
  await sb().from('collection_runs').insert({ facility: run.facility, keyword: run.keyword, found_count: run.found, errors: run.errors });
}

export async function getTargets(): Promise<SupplyTarget[]> {
  if (!supabaseEnabled()) return mem().targets;
  const { data, error } = await sb().from('supply_targets').select('*').order('started_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ id: r.id, facility: r.facility, productName: r.product_name, supplyChannel: r.supply_channel, supplyPrice: r.supply_price, keyword: r.keyword, startedAt: r.started_at, active: r.active }));
}

export async function addTarget(t: Omit<SupplyTarget, 'id'>): Promise<SupplyTarget> {
  if (!supabaseEnabled()) {
    const nt = { ...t, id: `T-${Date.now()}` };
    mem().targets.unshift(nt);
    persist();
    return nt;
  }
  const { data, error } = await sb().from('supply_targets').insert({ facility: t.facility, product_name: t.productName, supply_channel: t.supplyChannel, supply_price: t.supplyPrice, keyword: t.keyword, started_at: t.startedAt, active: t.active }).select().single();
  if (error) throw error;
  return { ...t, id: data.id };
}

export async function deleteTarget(id: string) {
  if (!supabaseEnabled()) { mem().targets = mem().targets.filter((t) => t.id !== id); persist(); return; }
  await sb().from('supply_targets').delete().eq('id', id);
}

export async function getSettings(): Promise<MonitorSettings> {
  if (!supabaseEnabled()) return mem().settings;
  const { data } = await sb().from('monitor_settings').select('*').eq('id', 1).maybeSingle();
  if (!data) return mem().settings;
  return { facilities: data.facilities, competitorFacilities: data.competitor_facilities, enabledChannels: data.enabled_channels, intervalHours: data.interval_hours };
}

export async function saveSettings(s: MonitorSettings) {
  if (!supabaseEnabled()) { mem().settings = s; persist(); return; }
  await sb().from('monitor_settings').upsert({ id: 1, facilities: s.facilities, competitor_facilities: s.competitorFacilities, enabled_channels: s.enabledChannels, interval_hours: s.intervalHours });
}

/** 마지막 자동 수집 시각 (수집 주기 판단용) */
export async function getLastRunAt(): Promise<string | null> {
  if (!supabaseEnabled()) return gr.__lastRun ?? mem().lastRun ?? null;
  const { data } = await sb().from('collection_runs').select('ran_at').order('ran_at', { ascending: false }).limit(1).maybeSingle();
  return data?.ran_at ?? null;
}
