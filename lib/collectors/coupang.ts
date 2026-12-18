/**
 * 쿠팡 파트너스 Open API – 상품 검색 (공식, 파트너스 가입 필요)
 * HMAC-SHA256 서명 방식. 반환 URL은 파트너스 추적 링크(상품 상세페이지로 이동)입니다.
 * 파트너스 약관에 따라 링크 노출 시 '쿠팡 파트너스 활동' 고지가 필요할 수 있습니다.
 */
import crypto from 'crypto';
import type { Collector, RawItem } from './types';

const HOST = 'https://api-gateway.coupang.com';
const PATH = '/v2/providers/affiliate_open_api/apis/openapi/products/search';

function authorization(method: string, path: string, query: string) {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const signedDate = `${String(d.getUTCFullYear()).slice(2)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  const message = signedDate + method + path + query;
  const signature = crypto.createHmac('sha256', process.env.COUPANG_SECRET_KEY!).update(message).digest('hex');
  return `CEA algorithm=HmacSHA256, access-key=${process.env.COUPANG_ACCESS_KEY}, signed-date=${signedDate}, signature=${signature}`;
}

export const coupangCollector: Collector = {
  name: '쿠팡 파트너스 API',
  method: 'official_api',
  channels: ['coupang'],
  isReady: () => Boolean(process.env.COUPANG_ACCESS_KEY && process.env.COUPANG_SECRET_KEY),
  readinessMessage() {
    return this.isReady() ? '연결됨' : 'COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY 미설정';
  },
  async search(query: string): Promise<RawItem[]> {
    const qs = `keyword=${encodeURIComponent(query)}&limit=10`;
    const res = await fetch(`${HOST}${PATH}?${qs}`, {
      headers: { Authorization: authorization('GET', PATH, qs), 'Content-Type': 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`쿠팡 API 오류 ${res.status}`);
    const json = await res.json();
    const items: any[] = json?.data?.productData ?? [];
    return items.map((it) => ({
      channel: 'coupang' as const,
      title: it.productName,
      price: Number(it.productPrice),
      originalPrice: null,
      imageUrl: it.productImage ?? null,
      url: it.productUrl,
      seller: '쿠팡',
      externalId: String(it.productId),
    }));
  },
};
