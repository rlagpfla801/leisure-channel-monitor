import { anyCollectorReady, collectorStatuses, runSearch } from './collectors';
import { facilityAliases, normalizeText, parseOptions } from './matching';
import { getListings, logRun, saveResults } from './store';
import { isLocal } from './local';
import type { ChannelId, CollectorStatus, Listing } from './types';

export interface FacilitySearchResult {
  mode: 'live' | 'sample';
  listings: Listing[];
  statuses: CollectorStatus[];
  errors: { collector: string; message: string }[];
  searchedAt: string;
}

/** 저장된 데이터(샘플 포함)에서 시설·키워드로 필터 */
async function fromStore(facility: string, keyword: string, origin?: 'sample' | 'live') {
  const all = await getListings();
  const aliases = facilityAliases(facility);
  const fac = normalizeText(facility);
  const tokens = normalizeText(keyword).split(' ').filter((w) => w.length > 1 && w !== fac);
  return all.filter((l) => {
    if (origin && l.origin !== origin) return false;
    const f = normalizeText(l.facility);
    if (!(f.includes(fac) || fac.includes(f) || aliases.some((a) => normalizeText(l.title).includes(a)))) return false;
    if (!tokens.length) return true;
    const t = normalizeText(l.title);
    return tokens.filter((w) => t.includes(w)).length >= Math.ceil(tokens.length / 2);
  });
}

/**
 * 시설/상품 검색.
 * 수집 API 키가 하나라도 설정되어 있으면 → 실제 수집 실행 후 DB 저장, 실데이터 반환
 * 아니면 → 샘플 데이터에서 검색 (화면에 '샘플 데이터'로 표시)
 */
export async function searchFacility(params: { facility: string; keyword?: string; referenceTitle?: string; channels?: ChannelId[] }): Promise<FacilitySearchResult> {
  const keyword = (params.keyword || params.facility).trim();
  const searchedAt = new Date().toISOString();
  if (!anyCollectorReady() && isLocal()) {
    // PC 실행에서는 샘플을 보여주지 않음
    return { mode: 'live', listings: [], statuses: collectorStatuses(), errors: [{ collector: '설정', message: '검색 API 키가 없습니다. [가격 수집 설정]에서 네이버 API HUB 키를 입력하세요. (노출 모니터링에서 수집한 상품은 각 화면에 자동 반영됩니다)' }], searchedAt };
  }
  if (!anyCollectorReady()) {
    return { mode: 'sample', listings: await fromStore(params.facility, keyword, 'sample'), statuses: collectorStatuses(), errors: [], searchedAt };
  }
  const out = await runSearch({
    facility: params.facility,
    keyword,
    reference: params.referenceTitle ? parseOptions(params.referenceTitle) : undefined,
    channels: params.channels,
  });
  await saveResults(params.facility, out.listings);
  await logRun({ facility: params.facility, keyword, found: out.listings.length, errors: out.errors.map((e) => `${e.collector}: ${e.message}`) });
  return { mode: 'live', listings: out.listings, statuses: out.statuses, errors: out.errors, searchedAt };
}
