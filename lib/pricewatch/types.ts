/** 등록 링크 판매가 확인 – 데이터 모델 */
export const PRICE_CHANNELS = ['야놀자', '롯데ON', '쿠팡', 'G마켓', '네이버쇼핑', '네이버플레이스'] as const;

export interface PriceLink {
  id: string;
  channel: string;        // 야놀자, 롯데ON, 쿠팡, 네이버플레이스, G마켓 등
  facility: string;       // 이 링크에서 확인할 시설 (예: 비발디파크 오션월드, 휘닉스파크)
  label: string;          // 메모 (예: 오션월드 종일권 상세, 야놀자 검색결과)
  url: string;
  enabled: boolean;
  createdAt: string;
}

export type PriceStatus = 'success' | 'no_match' | 'no_price' | 'filtered' | 'blocked' | 'failed';

export interface PriceItem { name: string | null; price: number; originalPrice: number | null; discountRate: number | null; url: string | null; basis: string }

export interface PriceResult {
  linkId: string;
  channel: string;
  facility: string;
  label: string;
  url: string;
  status: PriceStatus;
  reason: string | null;
  pageKind: 'detail' | 'list' | null;
  httpStatus: number | null;
  robots: { status: string; summary: string } | null;
  screenshot: string | null;
  totalCards: number | null;
  items: PriceItem[];
  startedAt: string;
  finishedAt: string;
}

export interface PriceRun { id: string; startedAt: string; finishedAt: string; results: PriceResult[] }

export interface PriceWatchDb { version: 1; links: PriceLink[]; runs: PriceRun[] }
