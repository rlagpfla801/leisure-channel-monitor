/**
 * 네이버 검색 API – 쇼핑 (공식)
 * https://developers.naver.com/docs/serviceapi/search/shopping/shopping.md
 * 네이버쇼핑에 입점한 G마켓·옥션·11번가·SSG·롯데ON·인터파크·쿠팡 등 판매처 상품을 판매처명(mallName)과 함께 반환합니다.
 * 1회 최대 100건, start 최대 1000. 일 25,000회 호출 한도.
 */
import { resolveChannelFromMall } from '../channels';
import type { Collector, RawItem } from './types';

interface NaverItem {
  title: string; link: string; image: string; lprice: string; hprice: string;
  mallName: string; productId: string; productType: string; brand: string; maker: string;
}

export const naverCollector: Collector = {
  name: '네이버 쇼핑 검색 API',
  method: 'naver_api',
  channels: ['naver', 'gmarket', 'auction', '11st', 'coupang', 'ssg', 'lotteon', 'interpark', 'tmon', 'wemakeprice', 'etc'],
  isReady: () => Boolean(process.env.NAVER_CLIENT_ID && process.env.NAVER_CLIENT_SECRET),
  readinessMessage() {
    return this.isReady() ? '연결됨' : 'NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 미설정';
  },
  async search(query: string): Promise<RawItem[]> {
    const out: RawItem[] = [];
    // 최대 300건(3페이지)까지 조회 – 레저 티켓은 보통 상위 결과에 집중됩니다.
    for (const start of [1, 101, 201]) {
      const url = `https://openapi.naver.com/v1/search/shop.json?query=${encodeURIComponent(query)}&display=100&start=${start}&sort=sim`;
      const res = await fetch(url, {
        headers: {
          'X-Naver-Client-Id': process.env.NAVER_CLIENT_ID!,
          'X-Naver-Client-Secret': process.env.NAVER_CLIENT_SECRET!,
        },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`네이버 API 오류 ${res.status}: ${await res.text()}`);
      const json = (await res.json()) as { total: number; items: NaverItem[] };
      for (const it of json.items) {
        // productType 4~9 = 중고/단종/판매예정 → 제외
        if (Number(it.productType) > 3) continue;
        out.push({
          channel: resolveChannelFromMall(it.mallName || '네이버'),
          title: it.title,
          price: Number(it.lprice),
          originalPrice: it.hprice ? Number(it.hprice) || null : null,
          imageUrl: it.image || null,
          url: it.link, // 판매처 상품 상세페이지(또는 네이버 가격비교 상세)로 연결되는 링크
          seller: it.mallName || null,
          externalId: it.productId,
        });
      }
      if (json.items.length < 100 || start + 100 > json.total) break;
    }
    return out;
  },
};
