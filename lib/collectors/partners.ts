/**
 * 제휴 파트너 API (클룩 / KKday)
 * 두 서비스 모두 공개 API가 아니라 제휴(어필리에이트/파트너) 계약 후 엔드포인트와 키가 발급됩니다.
 * 계약 후 받은 문서의 엔드포인트·응답 필드에 맞춰 search() 를 채워주세요.
 * 키가 없으면 '수집 불가(제휴 필요)'로 표시됩니다.
 */
import type { Collector, RawItem } from './types';

function partnerCollector(opts: { name: string; channel: 'klook' | 'kkday'; envKey: string; endpointEnv: string }): Collector {
  return {
    name: opts.name,
    method: 'partner_api',
    channels: [opts.channel],
    isReady: () => Boolean(process.env[opts.envKey] && process.env[opts.endpointEnv]),
    readinessMessage() {
      if (!process.env[opts.envKey]) return `${opts.envKey} 미설정 (제휴 계약 필요)`;
      if (!process.env[opts.endpointEnv]) return `${opts.endpointEnv} 미설정 (제휴 문서의 상품검색 엔드포인트)`;
      return '연결됨';
    },
    async search(query: string): Promise<RawItem[]> {
      const res = await fetch(`${process.env[opts.endpointEnv]}?q=${encodeURIComponent(query)}`, {
        headers: { Authorization: `Bearer ${process.env[opts.envKey]}` },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`${opts.name} 오류 ${res.status}`);
      const json = await res.json();
      // TODO: 제휴 문서의 응답 구조에 맞게 매핑
      const items: any[] = json?.items ?? json?.data ?? [];
      return items.map((it) => ({
        channel: opts.channel,
        title: it.title ?? it.name,
        price: Number(it.price ?? it.sale_price),
        originalPrice: Number(it.market_price ?? it.original_price) || null,
        imageUrl: it.image ?? it.cover_image ?? null,
        url: it.url ?? it.deeplink,
        seller: opts.name.split(' ')[0],
        externalId: String(it.id ?? it.product_id ?? ''),
      }));
    },
  };
}

export const klookCollector = partnerCollector({ name: '클룩 제휴 API', channel: 'klook', envKey: 'KLOOK_AFFILIATE_API_KEY', endpointEnv: 'KLOOK_API_ENDPOINT' });
export const kkdayCollector = partnerCollector({ name: 'KKday 파트너 API', channel: 'kkday', envKey: 'KKDAY_PARTNER_API_KEY', endpointEnv: 'KKDAY_API_ENDPOINT' });
