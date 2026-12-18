import { anyCollectorReady, collectorStatuses } from './collectors';
import { getHistory, getListings, getSettings, getTargets, supabaseEnabled } from './store';

export async function loadAll() {
  const [listings, history, targets, settings] = await Promise.all([getListings(), getHistory(), getTargets(), getSettings()]);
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
