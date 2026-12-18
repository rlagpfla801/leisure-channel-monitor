import type { ChannelId, CollectMethod } from '../types';

/** 수집기가 반환하는 원시 상품 (가공 전) */
export interface RawItem {
  channel: ChannelId;
  title: string;
  price: number;
  originalPrice?: number | null;
  imageUrl?: string | null;
  url: string;
  seller?: string | null;
  externalId?: string | null;
  /** 가격이 요약문 추출 등 불확실한 값이면 true → 항상 '추정' */
  forceEstimated?: boolean;
  /** 검색 요약문 (관련도 판정용) */
  snippet?: string;
  /** 공개 판매 페이지라 직접 확인 가능한지 */
  verifiable?: boolean;
}

export interface Collector {
  /** 이 수집기가 커버하는 채널 */
  channels: ChannelId[];
  method: CollectMethod;
  name: string;
  isReady(): boolean;
  readinessMessage(): string;
  search(query: string): Promise<RawItem[]>;
}
