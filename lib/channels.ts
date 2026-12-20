import type { Channel, ChannelId } from './types';

/**
 * 모니터링 대상 판매채널.
 * method 는 '허용된 방식'으로 데이터를 가져올 수 있는 경로입니다.
 *  - naver_api : 네이버 API HUB 웹문서·블로그·카페 검색 결과에서 링크 도메인/본문으로 식별
 *               (네이버 쇼핑 검색 API는 2026-07-31 종료)
 *  - official_api / partner_api : 해당 채널 API 키 입력 시 직접 수집
 *  - unavailable : 공개 API가 없고 약관상 크롤링이 허용되지 않아 '수집 불가'
 */
export const CHANNELS: Channel[] = [
  { id: 'gmarket', name: 'G마켓', type: '오픈마켓', method: 'naver_api', aliases: ['G마켓', '지마켓', 'gmarket'] },
  { id: 'auction', name: '옥션', type: '오픈마켓', method: 'naver_api', aliases: ['옥션', 'auction'] },
  { id: '11st', name: '11번가', type: '오픈마켓', method: 'official_api', aliases: ['11번가', '11st'], note: '11번가 오픈API + 웹 검색 탐지' },
  { id: 'naver', name: '네이버쇼핑', type: '가격비교', method: 'naver_api', aliases: ['네이버', '스마트스토어', '네이버쇼핑', 'naver'], note: '스마트스토어 판매자 포함' },
  { id: 'coupang', name: '쿠팡', type: '오픈마켓', method: 'official_api', aliases: ['쿠팡', 'coupang'], note: '쿠팡 파트너스 API' },
  { id: 'tmon', name: '티몬', type: '소셜커머스', method: 'naver_api', aliases: ['티몬', 'tmon'], note: '서비스 운영 상태 확인 필요' },
  { id: 'wemakeprice', name: '위메프', type: '소셜커머스', method: 'naver_api', aliases: ['위메프', 'wemakeprice'], note: '서비스 운영 상태 확인 필요' },
  { id: 'kakao', name: '카카오톡 쇼핑', type: '종합몰', method: 'unavailable', aliases: ['카카오', '톡스토어', '카카오톡 쇼핑하기', 'kakao'], note: '공개 상품검색 API 없음' },
  { id: 'ssg', name: 'SSG', type: '종합몰', method: 'naver_api', aliases: ['SSG', 'SSG.COM', '신세계몰', '이마트몰'] },
  { id: 'lotteon', name: '롯데ON', type: '종합몰', method: 'naver_api', aliases: ['롯데ON', '롯데온', '롯데닷컴', 'lotteon'] },
  { id: 'interpark', name: '인터파크', type: '여행·레저', method: 'naver_api', aliases: ['인터파크', 'NOL', 'interpark'], note: '인터파크 티켓/투어' },
  { id: 'yanolja', name: '야놀자', type: '여행·레저', method: 'unavailable', aliases: ['야놀자', 'yanolja'], note: '공개 API 없음 · 제휴 데이터 필요' },
  { id: 'yeogi', name: '여기어때', type: '여행·레저', method: 'unavailable', aliases: ['여기어때', 'goodchoice'], note: '공개 API 없음 · 제휴 데이터 필요' },
  { id: 'klook', name: '클룩', type: '여행·레저', method: 'partner_api', aliases: ['클룩', 'klook'], note: '클룩 어필리에이트 API' },
  { id: 'kkday', name: 'KKday', type: '여행·레저', method: 'partner_api', aliases: ['KKday', 'kkday'], note: 'KKday 파트너 API' },
  { id: 'naverplace', name: '네이버플레이스', type: '여행·레저', method: 'unavailable', aliases: ['네이버플레이스', '네이버 예약', '플레이스'], note: 'PC 버전에서 등록 링크 가격 확인' },
  { id: 'etc', name: '기타 판매처', type: '기타', method: 'naver_api', aliases: [], note: '블로그·카페 등 기타 판매처' },
];

export const CHANNEL_MAP = Object.fromEntries(CHANNELS.map((c) => [c.id, c])) as Record<ChannelId, Channel>;

export const channelName = (id: ChannelId) => CHANNEL_MAP[id]?.name ?? id;

export const METHOD_LABEL: Record<Channel['method'], string> = {
  naver_api: '네이버 API HUB 검색',
  official_api: '공식 API',
  partner_api: '제휴 API',
  unavailable: '수집 불가',
};

const DOMAINS: [RegExp, ChannelId][] = [
  [/(^|\.)gmarket\.co\.kr$/, 'gmarket'], [/(^|\.)auction\.co\.kr$/, 'auction'], [/(^|\.)11st\.co\.kr$/, '11st'],
  [/(^|\.)coupang\.com$/, 'coupang'], [/(^|\.)tmon\.co\.kr$/, 'tmon'], [/(^|\.)wemakeprice\.com$/, 'wemakeprice'],
  [/(^|\.)ssg\.com$/, 'ssg'], [/(^|\.)lotteon\.com$/, 'lotteon'], [/(^|\.)(interpark\.com|nol\.com|nol-universe\.com)$/, 'interpark'],
  [/(^|\.)yanolja\.com$/, 'yanolja'], [/(^|\.)(yeogi\.com|goodchoice\.kr)$/, 'yeogi'], [/(^|\.)klook\.com$/, 'klook'],
  [/(^|\.)kkday\.com$/, 'kkday'], [/(^|\.)(gift\.kakao\.com|store\.kakao\.com)$/, 'kakao'],
  [/^(smartstore|brand|shopping|search\.shopping)\.naver\.com$/, 'naver'],
  [/^(map|place|pcmap\.place|booking|m\.place|m\.booking)\.naver\.com$/, 'naverplace'], [/^naver\.me$/, 'naverplace'],
];

/** 판매 페이지 URL의 도메인 → 채널 ID (블로그·카페 등은 null) */
export function resolveChannelFromUrl(url: string): ChannelId | null {
  try {
    const h = new URL(url).hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    for (const [re, id] of DOMAINS) if (re.test(h)) return id;
  } catch { /* noop */ }
  return null;
}

/** 판매처명 → 채널 ID */
export function resolveChannelFromMall(mallName: string): ChannelId {
  const m = mallName.trim().toLowerCase();
  for (const c of CHANNELS) {
    if (c.id === 'naver' || c.id === 'etc') continue;
    if (c.aliases.some((a) => m === a.toLowerCase() || m.includes(a.toLowerCase()))) return c.id;
  }
  // 네이버 쇼핑 API는 스마트스토어 상품의 mallName 에 스토어명이 들어옵니다 → 네이버쇼핑(스마트스토어)으로 분류
  return 'naver';
}

// 검증된 범주형 팔레트(8색)를 채널에 고정 배정 – 필터로 채널 수가 바뀌어도 색이 유지됩니다.
const S = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const CHANNEL_COLORS: Record<ChannelId, string> = {
  gmarket: S[0], auction: S[1], '11st': S[7], naver: S[5], coupang: S[3], tmon: S[6], wemakeprice: S[4],
  kakao: S[3], ssg: S[2], lotteon: S[7], interpark: S[6], yanolja: S[4], yeogi: S[2], klook: S[1], kkday: S[2], naverplace: S[0], etc: '#8a94a6',
};
