import { anyCollectorReady, collectorStatuses } from './collectors';
import { getHistory, getListings, getSettings, getTargets, supabaseEnabled } from './store';

export async function loadAll() {
  const [allListings, allHistory, targets, settings] = await Promise.all([getListings(), getHistory(), getTargets(), getSettings()]);
  // 수집 API가 연결되면 샘플 데이터는 숨기고 실제 수집분만 보여줍니다 (숫자가 섞이지 않도록)
  const live = anyCollectorReady();
  const listings = live ? allListings.filter((l) => l.origin === 'live') : allListings;
  const history = live ? allHistory.filter((h) => h.origin === 'live') : allHistory;
  return {
    listings, history, targets, settings,
    statuses: collectorStatuses(),
    liveReady: anyCollectorReady(),
    db: supabaseEnabled() ? 'supabase' : 'memory',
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
