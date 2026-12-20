/**
 * ⚠️ 샘플 데이터 – 화면 설계·시연용 가상 데이터입니다. 실제 판매 가격이 아닙니다.
 * 모든 레코드는 origin: 'sample' 로 표시되며 화면에 '샘플 데이터' 배지가 붙습니다.
 */
import type { ChannelId, Listing, PricePoint, SupplyTarget } from './types';
import { dedupKey, optionKey, parseOptions } from './matching';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SEARCH_URL: Record<ChannelId, (q: string) => string> = {
  gmarket: (q) => `https://browse.gmarket.co.kr/search?keyword=${encodeURIComponent(q)}`,
  auction: (q) => `https://browse.auction.co.kr/search?keyword=${encodeURIComponent(q)}`,
  '11st': (q) => `https://search.11st.co.kr/Search.tmall?kwd=${encodeURIComponent(q)}`,
  naver: (q) => `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(q)}`,
  coupang: (q) => `https://www.coupang.com/np/search?q=${encodeURIComponent(q)}`,
  tmon: (q) => `https://search.tmon.co.kr/search/?keyword=${encodeURIComponent(q)}`,
  wemakeprice: (q) => `https://search.wemakeprice.com/search?keyword=${encodeURIComponent(q)}`,
  kakao: () => `https://store.kakao.com/`,
  ssg: (q) => `https://www.ssg.com/search.ssg?query=${encodeURIComponent(q)}`,
  lotteon: (q) => `https://www.lotteon.com/search/search/search.ecn?render=search&q=${encodeURIComponent(q)}`,
  interpark: (q) => `https://travel.interpark.com/search?q=${encodeURIComponent(q)}`,
  yanolja: (q) => `https://www.yanolja.com/search/${encodeURIComponent(q)}`,
  yeogi: (q) => `https://www.yeogi.com/domestic-accommodations?keyword=${encodeURIComponent(q)}`,
  klook: (q) => `https://www.klook.com/ko/search/result/?query=${encodeURIComponent(q)}`,
  kkday: (q) => `https://www.kkday.com/ko/product/productlist?keyword=${encodeURIComponent(q)}`,
  naverplace: (q) => `https://map.naver.com/p/search/${encodeURIComponent(q)}`,
  etc: (q) => `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(q)}`,
};
export const channelSearchUrl = (c: ChannelId, q: string) => SEARCH_URL[c](q);

const PALETTE = ['#1e3a8a', '#1d4ed8', '#0369a1', '#0f766e', '#7c3aed', '#be123c', '#b45309'];
function placeholderImage(label: string, i: number) {
  const color = PALETTE[i % PALETTE.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="${color}"/><text x="80" y="72" font-size="20" font-family="sans-serif" fill="#fff" text-anchor="middle">${label.slice(0, 5)}</text><text x="80" y="104" font-size="13" font-family="sans-serif" fill="#cbd5e1" text-anchor="middle">SAMPLE</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface ProductSeed { facility: string; base: number; original: number; titles: string[]; period: string; conditions: string; }

const PRODUCTS: ProductSeed[] = [
  { facility: '비발디파크', base: 25000, original: 72000, period: '2026.12.01 ~ 2027.02.28', conditions: '주중·주말 공통 (일부 공휴일 제외)',
    titles: ['비발디파크 오션월드 종일권 대인', '비발디파크 오션월드 종일권 소인', '비발디파크 오션월드 오후권 대인 주중', '[특가] 비발디파크 오션월드 종일권 대소공통'] },
  { facility: '비발디파크', base: 54000, original: 98000, period: '2026.12.10 ~ 2027.03.15', conditions: '주중 전용',
    titles: ['비발디파크 스키월드 리프트 종일권 대인 주중', '비발디파크 스키월드 리프트 오후권 소인'] },
  { facility: '캐리비안베이', base: 29000, original: 85000, period: '2026.10.01 ~ 2027.03.31', conditions: '주중 / 주말 별도',
    titles: ['캐리비안베이 종일권 대인 주중', '캐리비안베이 종일권 대인 주말', '캐리비안베이 오후권 소인', '캐리비안베이 종일권 2인 패키지'] },
  { facility: '롯데월드 어드벤처', base: 39000, original: 62000, period: '2026.12.01 ~ 2027.01.31', conditions: '전일 사용 가능',
    titles: ['롯데월드 어드벤처 종일 자유이용권 대인', '롯데월드 어드벤처 오후권 대인 (16시 이후)', '롯데월드 어드벤처 종일권 소인'] },
  { facility: '에버랜드', base: 42000, original: 68000, period: '2026.12.01 ~ 2027.02.28', conditions: '주중 / 주말·공휴일 별도',
    titles: ['에버랜드 종일권 대인 주중', '에버랜드 오후권 대인', '에버랜드 종일권 소인 주말'] },
  { facility: '서울랜드', base: 27000, original: 52000, period: '2026.11.15 ~ 2027.02.28', conditions: '전일',
    titles: ['서울랜드 자유이용권 종일 대인', '서울랜드 야간권 대인'] },
  { facility: '웅진플레이도시', base: 31000, original: 55000, period: '2026.12.01 ~ 2027.02.28', conditions: '주중 전용',
    titles: ['웅진플레이도시 워터파크 종일권 대인 주중', '웅진플레이도시 워터파크 오후권 소인'] },
  { facility: '테르메덴', base: 22000, original: 38000, period: '2026.12.01 ~ 2027.03.31', conditions: '주중 / 주말 별도',
    titles: ['테르메덴 온천 워터파크 종일권 대인', '테르메덴 종일권 소인 주말'] },
  { facility: '아쿠아필드', base: 33000, original: 49000, period: '2026.12.01 ~ 2027.01.31', conditions: '전일',
    titles: ['아쿠아필드 하남 찜질스파 종일권 대인', '아쿠아필드 고양 워터파크 오후권 대인'] },
];

const CHANNEL_POOL: ChannelId[] = ['gmarket', 'auction', '11st', 'naver', 'coupang', 'ssg', 'lotteon', 'interpark', 'yanolja', 'yeogi', 'klook', 'kkday', 'tmon', 'etc'];
const SELLERS = ['레저티켓몰', '여행상회', '티켓나라', '해피레저', '조이티켓', '스마일투어', '공식판매처', '굿데이티켓'];

const NOW = new Date('2026-12-18T09:00:00+09:00');
const DAYS = 14;

function build() {
  const listings: Listing[] = [];
  const history: PricePoint[] = [];
  let n = 0;
  PRODUCTS.forEach((p, pi) => {
    const r = rng(1000 + pi * 97);
    p.titles.forEach((title, ti) => {
      const opts = parseOptions(title);
      const ageFactor = opts.ageGroup === '소인' ? 0.8 : 1;
      const typeFactor = opts.ticketType === '오후권' ? 0.82 : opts.ticketType === '야간권' ? 0.7 : opts.ticketType === '패키지' ? 1.85 : 1;
      const dayFactor = opts.dayType === '주말·공휴일' ? 1.12 : 1;
      const ref = Math.round((p.base * ageFactor * typeFactor * dayFactor) / 100) * 100;
      const count = 5 + Math.floor(r() * 6);
      const pool = [...CHANNEL_POOL].sort(() => r() - 0.5).slice(0, count);
      if (p.facility === '비발디파크' && !pool.includes('gmarket')) pool[0] = 'gmarket';
      pool.forEach((ch, ci) => {
        n++;
        const id = `S-${String(n).padStart(4, '0')}`;
        const spread = (r() - 0.45) * 0.18;
        const price = Math.round((ref * (1 + spread)) / 100) * 100;
        const original = Math.round((p.original * ageFactor * typeFactor * dayFactor) / 1000) * 1000;
        const seller = ch === 'naver' || ch === 'gmarket' || ch === 'auction' || ch === '11st' || ch === 'coupang' || ch === 'etc'
          ? SELLERS[Math.floor(r() * SELLERS.length)] : null;
        const statusRoll = r();
        const status = statusRoll > 0.93 ? '판매 종료' : statusRoll > 0.88 ? '확인 불가' : '판매 중';
        const estimated = r() > 0.8;
        const ok = optionKey(opts);
        const collectedAt = new Date(NOW.getTime() - Math.floor(r() * 10) * 3600_000).toISOString();
        listings.push({
          id, facility: p.facility, channel: ch,
          title: (estimated ? `${title.replace(p.facility, p.facility + ' 인근')} 묶음` : title) + (ci % 3 === 0 ? ' 모바일 즉시발송' : ''),
          price, originalPrice: r() > 0.15 ? original : null,
          options: opts, optionKey: ok,
          usagePeriod: p.period, conditions: p.conditions,
          imageUrl: r() > 0.12 ? placeholderImage(p.facility, pi + ti) : null,
          url: channelSearchUrl(ch, title),
          seller: seller ?? null, collectedAt, status,
          matchType: estimated ? '추정' : '확인됨', matchScore: estimated ? 55 + Math.floor(r() * 18) : 78 + Math.floor(r() * 22),
          origin: 'sample', externalId: null,
          dedupKey: dedupKey(p.facility, ch, ok, seller, price),
        });
        // 14일 가격 이력 (뒤로 갈수록 현재가에 수렴)
        let hp = Math.round((price * (1.04 + r() * 0.08)) / 100) * 100;
        for (let d = DAYS - 1; d >= 0; d--) {
          const date = new Date(NOW.getTime() - d * 86400_000);
          if (d === 0) hp = price;
          else if (r() > 0.7) hp = Math.round((hp * (0.96 + r() * 0.06)) / 100) * 100;
          history.push({ listingId: id, facility: p.facility, channel: ch, optionKey: ok, price: hp, collectedAt: date.toISOString(), origin: 'sample' });
        }
      });
    });
  });
  // 동일 판매자가 G마켓·옥션에 같은 상품을 중복 노출한 예시
  const g = listings.find((l) => l.facility === '비발디파크' && l.channel === 'gmarket');
  if (g) {
    const dup: Listing = { ...g, id: 'S-DUP1', channel: 'auction', url: channelSearchUrl('auction', g.title), dedupKey: dedupKey(g.facility, 'auction', g.optionKey, g.seller, g.price) };
    listings.push(dup);
  }
  return { listings, history };
}

const built = build();
export const SAMPLE_LISTINGS: Listing[] = built.listings;
export const SAMPLE_HISTORY: PricePoint[] = built.history;

export const SAMPLE_TARGETS: SupplyTarget[] = [
  { id: 'T-1', facility: '비발디파크', productName: '오션월드 종일권', supplyChannel: 'gmarket', supplyPrice: 25000, keyword: '비발디파크 오션월드 종일권', startedAt: '2026-12-08', active: true },
  { id: 'T-2', facility: '비발디파크', productName: '스키월드 리프트 종일권', supplyChannel: '11st', supplyPrice: 54000, keyword: '비발디파크 리프트 종일권', startedAt: '2026-12-12', active: true },
];

export const DEFAULT_FACILITIES = ['비발디파크'];
export const DEFAULT_COMPETITORS = ['캐리비안베이', '롯데월드 어드벤처', '에버랜드', '서울랜드', '웅진플레이도시', '테르메덴', '아쿠아필드'];
