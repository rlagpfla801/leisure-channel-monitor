export type ChannelId =
  | 'gmarket' | 'auction' | '11st' | 'naver' | 'coupang' | 'tmon' | 'wemakeprice'
  | 'kakao' | 'ssg' | 'lotteon' | 'interpark' | 'yanolja' | 'yeogi' | 'klook' | 'kkday' | 'naverplace' | 'etc';

/** 채널 수집 방식 */
export type CollectMethod =
  | 'naver_api'      // 네이버 API HUB 웹·블로그·카페 검색 (쇼핑 검색 API는 2026-07-31 종료)
  | 'official_api'   // 해당 쇼핑몰 공식 오픈API
  | 'partner_api'    // 제휴 계약 후 제공되는 파트너 API
  | 'unavailable';   // 허용된 수집 경로 없음 → 수집 불가

export interface Channel {
  id: ChannelId;
  name: string;
  type: '오픈마켓' | '가격비교' | '소셜커머스' | '종합몰' | '여행·레저' | '기타';
  method: CollectMethod;
  /** 네이버 쇼핑 결과의 mallName 매칭용 별칭 */
  aliases: string[];
  note?: string;
}

export type ExposureStatus = '판매 중' | '판매 종료' | '확인 불가';
/** 실제 확인된 노출 vs 검색 결과에서 추정한 유사 상품 */
export type MatchType = '확인됨' | '추정';
export type DataOrigin = 'sample' | 'live';

export interface ProductOptions {
  ticketType?: string;   // 종일권, 오후권, 야간권, 패키지 등
  ageGroup?: string;     // 대인, 소인, 대소공통
  dayType?: string;      // 주중, 주말, 주말·공휴일, 전일
  season?: string;       // 이용 시즌/기간 표기
  bundle?: string;       // 2인, 3인, 4인 패키지 등
}

export interface Listing {
  id: string;
  facility: string;
  channel: ChannelId;
  title: string;
  price: number;
  originalPrice?: number | null;
  options: ProductOptions;
  optionKey: string;           // 동일 상품 판별용 정규화 옵션키
  usagePeriod?: string | null; // 사용기간
  conditions?: string | null;  // 이용조건
  imageUrl?: string | null;
  url: string;
  seller?: string | null;
  collectedAt: string;         // ISO
  status: ExposureStatus;
  matchType: MatchType;
  matchScore: number;          // 0~100
  origin: DataOrigin;
  externalId?: string | null;  // 채널 측 상품 ID
  dedupKey: string;            // 중복 노출 판별 키
  /** 가격 근거: page=판매 페이지에서 확인, snippet=검색 요약문 추정, robots_blocked=사이트가 자동 확인 불허, no_data/failed=페이지 확인 실패, api=채널 공식 API */
  verification?: 'api' | 'page' | 'snippet' | 'robots_blocked' | 'no_data' | 'failed' | null;
  /** 노출 모니터링(등록 URL)에서 온 상품의 노출 정보 */
  exposure?: { page: string; pageType: string; section: string; positionInSection: number; isAd: boolean; isDeal: boolean; dealReason: string | null } | null;
}

export interface PricePoint {
  listingId: string;
  facility: string;
  channel: ChannelId;
  optionKey: string;
  price: number;
  collectedAt: string;
  origin: DataOrigin;
}

export interface SupplyTarget {
  id: string;
  facility: string;
  productName: string;
  supplyChannel: ChannelId;
  supplyPrice: number;
  keyword: string;
  startedAt: string;  // 특가 공급 시작일
  active: boolean;
}

export interface MonitorSettings {
  facilities: string[];
  competitorFacilities: string[];
  enabledChannels: ChannelId[];
  intervalHours: number;
}

export interface CollectorStatus {
  channel: ChannelId;
  method: CollectMethod;
  ready: boolean;
  /** ready: 수집 가능 / pending: API 키만 넣으면 수집 가능 / unavailable: 허용된 수집 경로 없음 */
  state: 'ready' | 'pending' | 'unavailable';
  message: string;
}
