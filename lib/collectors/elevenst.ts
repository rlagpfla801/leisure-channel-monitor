/**
 * 11번가 오픈API – 상품검색 (공식)
 * https://openapi.11st.co.kr  (apiCode=ProductSearch, 응답 XML)
 */
import type { Collector, RawItem } from './types';

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`));
  return m ? m[1].trim() : '';
};

export const elevenstCollector: Collector = {
  name: '11번가 오픈API',
  method: 'official_api',
  channels: ['11st'],
  isReady: () => Boolean(process.env.ELEVENST_API_KEY),
  readinessMessage() {
    return this.isReady() ? '연결됨' : 'ELEVENST_API_KEY 미설정 (네이버쇼핑 입점분은 네이버 API로 수집)';
  },
  async search(query: string): Promise<RawItem[]> {
    const url = `http://openapi.11st.co.kr/openapi/OpenApiService.tmall?key=${process.env.ELEVENST_API_KEY}&apiCode=ProductSearch&keyword=${encodeURIComponent(query)}&pageSize=100`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`11번가 API 오류 ${res.status}`);
    const buf = await res.arrayBuffer();
    let xml: string;
    try { xml = new TextDecoder('euc-kr').decode(buf); } catch { xml = new TextDecoder().decode(buf); }
    const products = xml.match(/<Product>[\s\S]*?<\/Product>/g) ?? [];
    return products.map((p) => {
      const price = Number(tag(p, 'SalePrice') || tag(p, 'ProductPrice'));
      const original = Number(tag(p, 'ProductPrice')) || null;
      return {
        channel: '11st' as const,
        title: tag(p, 'ProductName'),
        price,
        originalPrice: original && original > price ? original : null,
        imageUrl: tag(p, 'ProductImage300') || tag(p, 'ProductImage') || null,
        url: tag(p, 'DetailPageUrl') || `https://www.11st.co.kr/products/${tag(p, 'ProductCode')}`,
        seller: tag(p, 'SellerNick') || null,
        externalId: tag(p, 'ProductCode'),
      };
    }).filter((x) => x.title && x.price > 0);
  },
};
