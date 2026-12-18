/**
 * 자사·경쟁사 키워드 분류 (규칙 기반, 외부 API 없음)
 *
 * 단순 포함 검사로 생기는 오탐을 줄이기 위해
 *  1) 브랜드명에 키워드가 있으면 강한 일치
 *  2) 상품명에서는 단어 경계(앞이 시작·공백·괄호)에서 시작할 때만 인정
 *  3) 2글자 이하 짧은 키워드(예: 소노)는 레저 관련 단어가 함께 있어야 인정
 *  4) 제외어(예: '소노 '가 들어간 무관 상품군)를 키워드별로 지정 가능
 */
export const DEFAULT_KEYWORDS = {
  own: ['소노', '비발디파크', '오션월드', '스노위랜드', '삼악산 케이블카', '오션어드벤처', '오션플레이'],
  competitor: ['휘닉스파크', '용평리조트', '엘리시안강촌', '웰리힐리파크', '캐리비안베이', '하이원리조트', '롯데워터파크'],
};

const LEISURE = /리조트|호텔|콘도|워터파크|스키|리프트|객실|숙박|이용권|입장권|티켓|패키지|케이블카|시즌권|렌탈|빌리지|캠핑|아쿠아|골프|숙소|1박|2박/;
const BOUNDARY_BEFORE = /[\s\[\(【<·,/|]|^$/;

const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const compact = (s) => norm(s).replace(/\s/g, '');

function nameHas(name, kw) {
  const n = norm(name);
  const k = norm(kw);
  // 단어 경계에서 시작하는 일치만 인정 (예: '소노' ↔ '알소노' 제외)
  let i = n.indexOf(k);
  while (i >= 0) {
    if (i === 0 || BOUNDARY_BEFORE.test(n[i - 1])) return true;
    i = n.indexOf(k, i + 1);
  }
  // 띄어쓰기 차이 허용 (삼악산케이블카 = 삼악산 케이블카)
  return k.includes(' ') && compact(name).includes(compact(kw));
}

/**
 * @returns {{ side: 'own'|'competitor'|null, keyword: string|null, basis: string|null }}
 */
export function classify({ name, brand }, keywords = DEFAULT_KEYWORDS) {
  const results = [];
  for (const side of ['own', 'competitor']) {
    for (const kw of keywords[side] || []) {
      if (!kw) continue;
      const short = compact(kw).length <= 2;
      if (brand && compact(brand).includes(compact(kw))) { results.push({ side, keyword: kw, basis: '브랜드명 일치', score: 3 }); continue; }
      if (nameHas(name, kw)) {
        if (short && !LEISURE.test(name)) continue; // '소노' 같은 짧은 키워드는 레저 단어가 함께 있어야 함
        results.push({ side, keyword: kw, basis: short ? '상품명 일치(레저 단어 동반)' : '상품명 일치', score: 2 });
      }
    }
  }
  if (!results.length) return { side: null, keyword: null, basis: null };
  results.sort((a, b) => b.score - a.score || b.keyword.length - a.keyword.length);
  return { side: results[0].side, keyword: results[0].keyword, basis: results[0].basis };
}

/**
 * 상품 유형 필터: 객실·숙박 상품은 빼고 입장권·이용권만 남기기
 *  - exclude 단어가 상품명에 있으면 제외 (객실+입장권 패키지도 숙박 상품으로 보고 제외)
 *  - strict=true 이면 include 단어(입장권·이용권·종일권 등)가 있는 상품만 인정
 *  - 브랜드명(예: 소노호텔앤리조트)은 검사하지 않고 상품명만 봅니다
 */
export const DEFAULT_FILTER = {
  enabled: true,
  strict: false,
  include: ['입장권', '이용권', '종일권', '오후권', '야간권', '자유이용권', '리프트', '시즌권', '탑승권', '티켓', '패스', '관람권', '할인권', '왕복권'],
  exclude: ['객실', '숙박', '숙소', '1박', '2박', '3박', '투숙', '체크인', '조식', '룸', '스위트', '디럭스', '스탠다드', '콘도', '펜션', '호캉스', '스테이', '소노벨', '소노캄', '소노펠리체', '소노문', '빌라'],
};

export function passesFilter(name, filter = DEFAULT_FILTER) {
  if (!filter || !filter.enabled) return { pass: true, reason: null };
  const n = (name || '').replace(/\s+/g, '');
  const hitEx = (filter.exclude || []).find((w) => w && n.includes(w.replace(/\s+/g, '')));
  if (hitEx) return { pass: false, reason: `제외어 '${hitEx}'` };
  if (filter.strict && !(filter.include || []).some((w) => w && n.includes(w.replace(/\s+/g, '')))) return { pass: false, reason: '입장권 관련 단어 없음' };
  return { pass: true, reason: null };
}
