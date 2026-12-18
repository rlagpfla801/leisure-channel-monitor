import { anyCollectorReady, collectorStatuses } from './collectors';
import { getHistory, getListings, getSettings, getTargets, supabaseEnabled } from './store';

export async function loadAll() {
  const [listings, history, targets, settings] = await Promise.all([getListings(), getHistory(), getTargets(), getSettings()]);
  return {
    listings, history, targets, settings,
    statuses: collectorStatuses(),
    liveReady: anyCollectorReady(),
    db: supabaseEnabled() ? 'supabase' : 'memory',
  } as const;
}
export type AllData = Awaited<ReturnType<typeof loadAll>>;
