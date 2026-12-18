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
