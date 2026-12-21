import { anyCollectorReady, collectorStatuses } from './collectors';
import { getHistory, getListings, getSettings, getTargets, supabaseEnabled } from './store';
import { isLocal, localKeyStatus } from './local';
import { exposureListings } from './exposure/to-listings';
import { priceLinkListings } from './pricewatch/to-listings';
import { getSnapshot } from './snapshot';

export async function loadAll() {
  const [allListings, allHistory, targets, settings] = await Promise.all([getListings(), getHistory(), getTargets(), getSettings()]);
  // 수집 API가 연결되면 샘플 데이터는 숨기고 실제 수집분만 보여줍니다 (숫자가 섞이지 않도록)
  // PC 실행(로컬)에서는 샘플을 절대 쓰지 않습니다
  const local = isLocal();
  // 웹 버전: PC에서 공유한 데이터가 있으면 샘플 대신 그 데이터를 표시
  const snap = local ? null : await getSnapshot();
  const shared = !!snap;
  if (snap?.settings) Object.assign(settings, snap.settings);
  const live = anyCollectorReady() || local || shared;
  let listings = live ? allListings.filter((l) => l.origin === 'live') : allListings;
  let history = live ? allHistory.filter((h) => h.origin === 'live') : allHistory;
  if (local || shared) {
    // 노출 모니터링(Playwright)으로 실제 페이지에서 확인한 상품·가격도 가격 화면에 반영
    const x = await exposureListings(settings).catch(() => ({ listings: [], history: [] }));
    // 사용자가 등록한 사이트별 링크에서 확인한 판매가
    const p = await priceLinkListings().catch(() => ({ listings: [], history: [] }));
    listings = [...p.listings, ...x.listings, ...listings];
    history = [...history, ...x.history, ...p.history];
  }
  return {
    listings, history, targets, settings,
    statuses: collectorStatuses(),
    liveReady: live,
    local,
    shared,
    syncedAt: snap?.syncedAt ?? null,
    /** PC 수집 데이터 기준 화면 (PC 실행 또는 웹 공유본) */
    pcData: local || shared,
    localKeys: local ? localKeyStatus() : [],
    db: supabaseEnabled() ? 'supabase' : local ? 'local' : 'memory',
    envCheck: envCheck(),
  } as const;
}
export type AllData = Awaited<ReturnType<typeof loadAll>>;

/** 진단용: 이 배포에서 보이는 수집 관련 환경변수 '이름'만 (값은 절대 노출하지 않음) */
function envCheck() {
  const names = Object.keys(process.env)
    .filter((k) => /NAVER|COUPANG|ELEVENST|KLOOK|KKDAY|SUPABASE|API_HUB/i.test(k))
    .filter((k) => (process.env[k] ?? '').trim() !== '')
    .sort();
  return {
    names,
    project: process.env.VERCEL_PROJECT_PRODUCTION_URL ?? null,
    vercelEnv: process.env.VERCEL_ENV ?? null,
  };
}
