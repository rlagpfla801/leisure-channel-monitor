import type { ChannelId, MatchType, ProductOptions } from './types';

/** HTML 태그·특수문자 제거 후 소문자·공백 정규화 */
export function normalizeText(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/[\[\]\(\)\{\}【】『』「」<>~!@#$%^&*_+=|\\/:;"',.?·•★☆♥▶►]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const TICKET_RULES: [RegExp, string][] = [
  [/패키지|세트|\+\s*(식사|조식|객실|숙박|리프트)|숙박권/, '패키지'],
  [/야간|나이트|night/i, '야간권'],
  [/오후|애프터|after|반일/i, '오후권'],
  [/종일|1일권|하루|all\s?day|full\s?day|자유이용/i, '종일권'],
  [/입장권|입장/, '입장권'],
];
const AGE_RULES: [RegExp, string][] = [
  [/대소\s*공통|성인\s*\/?\s*소인\s*공통|공통권/, '대소공통'],
  [/소인|어린이|아동|청소년|키즈|child|kid/i, '소인'],
  [/대인|성인|어른|adult/i, '대인'],
];
const DAY_RULES: [RegExp, string][] = [
  [/주말\s*[\/·및,]?\s*공휴일|주말|토요일|일요일|공휴일|weekend/i, '주말·공휴일'],
  [/주중|평일|weekday/i, '주중'],
  [/전일|상시|주중\s*\/\s*주말/, '전일'],
];

/** 상품명에서 권종·대인/소인·이용일·인원 패키지 옵션을 추출 */
export function parseOptions(rawTitle: string): ProductOptions {
  const t = normalizeText(rawTitle);
  const pick = (rules: [RegExp, string][]) => rules.find(([re]) => re.test(t))?.[1];
  const bundleMatch = t.match(/(\d)\s*인\s*(권|패키지|세트)?/);
  const seasonMatch = rawTitle.match(/(\d{1,2}\s*월\s*~?\s*\d{0,2}\s*월?|\d{4}\.\d{1,2}\.\d{1,2}\s*~\s*\d{4}\.\d{1,2}\.\d{1,2}|성수기|비수기|준성수기|여름|겨울|시즌)/);
  return {
    ticketType: pick(TICKET_RULES),
    ageGroup: pick(AGE_RULES),
    dayType: pick(DAY_RULES),
    bundle: bundleMatch ? `${bundleMatch[1]}인` : undefined,
    season: seasonMatch ? seasonMatch[1].replace(/\s+/g, '') : undefined,
  };
}

/** 옵션 기준 동일 상품 비교 키. 상품명이 같아도 옵션이 다르면 다른 키 */
export function optionKey(o: ProductOptions): string {
  return [o.ticketType ?? '권종미상', o.ageGroup ?? '연령미상', o.dayType ?? '이용일미상', o.bundle ?? '1인'].join('|');
}

export function optionLabel(o: ProductOptions): string {
  return [o.ticketType, o.ageGroup, o.dayType, o.bundle, o.season].filter(Boolean).join(' · ') || '옵션 확인 불가';
}

/**
 * 중복 노출 판별 키: 시설 + 옵션키 + 판매처 + 가격.
 * 같은 판매자가 여러 오픈마켓(G마켓·옥션 등)에 동일 상품을 올린 경우 channel 을 빼고 비교한 crossKey 로 묶습니다.
 */
export function dedupKey(facility: string, channel: ChannelId, optKey: string, seller: string | null | undefined, price: number) {
  return `${normalizeText(facility)}#${channel}#${optKey}#${normalizeText(seller ?? '')}#${price}`;
}
export function crossChannelKey(facility: string, optKey: string, seller: string | null | undefined) {
  return `${normalizeText(facility)}#${optKey}#${normalizeText(seller ?? '')}`;
}

const FACILITY_ALIASES: Record<string, string[]> = {
  비발디파크: ['비발디', '비발디파크', '오션월드', 'vivaldi'],
  캐리비안베이: ['캐리비안베이', '캐리비안', '캐베', 'caribbean bay'],
  '롯데월드 어드벤처': ['롯데월드', 'lotte world'],
  에버랜드: ['에버랜드', 'everland'],
  서울랜드: ['서울랜드', 'seoulland'],
  웅진플레이도시: ['웅진플레이도시', '플레이도시'],
  테르메덴: ['테르메덴'],
  아쿠아필드: ['아쿠아필드'],
};

export function facilityAliases(facility: string): string[] {
  const key = Object.keys(FACILITY_ALIASES).find((k) => facility.includes(k) || k.includes(facility));
  return (key ? FACILITY_ALIASES[key] : [facility]).map((a) => a.toLowerCase());
}

/**
 * 검색 결과 상품이 '실제 확인된 노출'인지 '추정 유사상품'인지 판정.
 *  - 시설명(별칭) 포함 + 키워드 토큰 대부분 포함 + 기준 옵션(권종) 일치 → 확인됨
 *  - 일부 일치 → 추정
 *  - 시설명 불일치 → 제외(null)
 */
export function scoreMatch(
  title: string,
  facility: string,
  keyword: string,
  reference?: ProductOptions,
): { score: number; type: MatchType } | null {
  const t = normalizeText(title);
  const hasFacility = facilityAliases(facility).some((a) => t.includes(a));
  if (!hasFacility) return null;
  const tokens = normalizeText(keyword).split(' ').filter((w) => w.length > 1);
  const hit = tokens.filter((w) => t.includes(w)).length;
  let score = 40 + (tokens.length ? Math.round((hit / tokens.length) * 40) : 20);
  if (reference) {
    const o = parseOptions(title);
    if (reference.ticketType && o.ticketType === reference.ticketType) score += 10;
    else if (reference.ticketType && o.ticketType && o.ticketType !== reference.ticketType) score -= 20;
    if (reference.ageGroup && o.ageGroup === reference.ageGroup) score += 10;
  } else {
    score += 10;
  }
  score = Math.max(0, Math.min(100, score));
  return { score, type: score >= 75 ? '확인됨' : '추정' };
}

export function discountRate(price: number, original?: number | null): number | null {
  if (!original || original <= price) return null;
  return Math.round(((original - price) / original) * 100);
}
