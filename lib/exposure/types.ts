/** 노출(Visibility) 모니터링 – 데이터 모델 */
export type Side = 'own' | 'competitor';
export type PageType = '메인' | '카테고리' | '특가' | '기획전' | '여행' | '기타';
export type PageRunStatus = 'success' | 'no_products' | 'blocked' | 'failed';

export interface WatchTarget {
  id: string;
  channel: string;       // G마켓 등 (URL로 자동 판별, 수정 가능)
  label: string;         // 등록 페이지명
  url: string;
  pageType: PageType;
  enabled: boolean;
  createdAt: string;
}

export interface Keywords { own: string[]; competitor: string[] }

/** 상품 유형 필터 (객실 제외, 입장권만) */
export interface ProductFilter { enabled: boolean; strict: boolean; include: string[]; exclude: string[] }

/** 한 번의 수집에서 한 페이지에서 본 상품 (자사·경쟁사 일치 상품만 저장) */
export interface SeenItem {
  section: string;
  positionInSection: number;
  positionOnPage: number;
  name: string | null;
  brand: string | null;
  price: number | null;
  originalPrice: number | null;
  discountRate: number | null;
  url: string | null;
  isAd: boolean;
  side: Side;
  keyword: string;
  basis: string;
}

export interface PageRun {
  targetId: string;
  label: string;
  channel: string;
  url: string;
  pageType: PageType;
  status: PageRunStatus;
  reason: string | null;
  httpStatus: number | null;
  robots: { status: string; summary: string } | null;
  mode: string;               // 비로그인 새 브라우저
  screenshot: string | null;  // local-data/shots/ 파일명
  totalProducts: number;      // 페이지에서 추출한 전체 상품 수
  filteredOut?: number;       // 키워드는 맞지만 상품 유형 필터(객실 등)로 제외된 수
  sections: string[];         // 페이지에서 확인된 구좌 목록
  items: SeenItem[];
  startedAt: string;
  finishedAt: string;
}

export interface CollectRun {
  id: string;
  startedAt: string;
  finishedAt: string;
  trigger: 'manual';
  pages: PageRun[];
}

/** 노출 상품의 누적 상태 (최초·최근 노출일, 노출 중/종료) */
export interface Exposure {
  key: string;            // targetId + 상품 식별자
  targetId: string;
  channel: string;
  label: string;
  pageType: PageType;
  side: Side;
  keyword: string;
  name: string | null;
  brand: string | null;
  url: string | null;
  section: string;
  positionInSection: number;
  positionOnPage: number;
  prevPositionOnPage: number | null;
  price: number | null;
  discountRate: number | null;
  isAd: boolean;
  firstSeen: string;
  lastSeen: string;
  active: boolean;        // 최근 성공 수집에서 노출 확인 여부
  endedAt: string | null; // 노출 종료 감지 시각
  newInLastRun: boolean;
}

export interface ExposureDb {
  version: 1;
  seedVersion?: number;
  targets: WatchTarget[];
  keywords: Keywords;
  filter: ProductFilter;
  runs: CollectRun[];
  exposures: Exposure[];
}
