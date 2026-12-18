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
