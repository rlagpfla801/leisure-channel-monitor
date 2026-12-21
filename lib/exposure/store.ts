/**
 * 로컬 JSON 저장소 (local-data/exposure-db.json)
 * PC에서 홈페이지를 실행할 때 사용합니다. 외부 DB·API 키가 필요 없습니다.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import type { CollectRun, Exposure, ExposureDb, Keywords, PageRun, ProductFilter, WatchTarget } from './types';

export const DATA_DIR = path.join(process.cwd(), 'local-data');
export const SHOT_DIR = path.join(DATA_DIR, 'shots');
const DB_FILE = path.join(DATA_DIR, 'exposure-db.json');

export const DEFAULT_KEYWORDS: Keywords = {
  own: ['소노', '비발디파크', '오션월드', '스노위랜드', '삼악산 케이블카', '오션어드벤처', '오션플레이'],
  competitor: ['휘닉스파크', '용평리조트', '엘리시안강촌', '웰리힐리파크', '캐리비안베이', '하이원리조트', '롯데워터파크'],
};

export const DEFAULT_FILTER: ProductFilter = {
  enabled: true,
  strict: false,
  include: ['입장권', '이용권', '종일권', '오후권', '야간권', '자유이용권', '리프트', '시즌권', '탑승권', '티켓', '패스', '관람권', '할인권', '왕복권'],
  exclude: ['객실', '숙박', '숙소', '1박', '2박', '3박', '투숙', '체크인', '조식', '룸', '스위트', '디럭스', '스탠다드', '콘도', '펜션', '호캉스', '스테이', '소노벨', '소노캄', '소노펠리체', '소노문', '빌라'],
};

/** collector/classify.mjs 의 passesFilter 와 같은 규칙 (저장된 노출에 즉시 재적용할 때 사용) */
export function passesFilter(name: string | null, f: ProductFilter): boolean {
  if (!f.enabled) return true;
  const n = (name ?? '').replace(/\s+/g, '');
  if (f.exclude.some((w) => w && n.includes(w.replace(/\s+/g, '')))) return false;
  if (f.strict && !f.include.some((w) => w && n.includes(w.replace(/\s+/g, '')))) return false;
  return true;
}

const now = () => new Date().toISOString();
const T = (id: string, channel: string, label: string, url: string, pageType: WatchTarget['pageType'], enabled = true): WatchTarget => ({ id, channel, label, url, pageType, enabled, createdAt: now() });
/** 메인 채널별 검색결과 URL */
const SEARCH_CH: [string, string, (q: string) => string][] = [
  ['yanolja', '야놀자', (q) => `https://www.yanolja.com/search/${encodeURIComponent(q)}`],
  ['lotteon', '롯데ON', (q) => `https://www.lotteon.com/search/search/search.ecn?render=search&platform=pc&q=${encodeURIComponent(q)}`],
  ['coupang', '쿠팡', (q) => `https://www.coupang.com/np/search?q=${encodeURIComponent(q)}`],
  ['gmarket', 'G마켓', (q) => `https://www.gmarket.co.kr/n/search?keyword=${encodeURIComponent(q)}`],
  ['naver', '네이버쇼핑', (q) => `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(q)}`],
];
const COMPETITOR_SEARCH = () => SEARCH_CH.flatMap(([id, ch, url]) => DEFAULT_KEYWORDS.competitor.map((kw, i) => T(`t-cq-${id}-${i}`, ch, `${ch} 검색: ${kw}`, url(kw), '카테고리')));
/** 처음 요청하신 판매채널 전체 (메인 페이지 기준 – 여행·레저·특가 페이지는 설정에서 추가·수정) */
const DEFAULT_TARGETS: WatchTarget[] = [
  // ── G마켓 (메인은 참고용으로 꺼 둠. 레저·티켓 검색결과, 여행, 특가 위주)
  T('t-gmarket-main', 'G마켓', 'G마켓 메인', 'https://www.gmarket.co.kr/', '메인', false),
  T('t-gmarket-tour', 'G마켓', 'G마켓 여행', 'https://gtour.gmarket.co.kr/', '여행'),
  T('t-gmarket-flash', 'G마켓', 'G마켓 플래시세일', 'https://www.gmarket.co.kr/n/flashsale', '특가'),
  T('t-gmarket-superdeal', 'G마켓', 'G마켓 슈퍼딜', 'https://www.gmarket.co.kr/n/superdeal', '특가'),
  T('t-gmarket-q-ski', 'G마켓', 'G마켓 검색: 스키장 리프트권', 'https://www.gmarket.co.kr/n/search?keyword=%EC%8A%A4%ED%82%A4%EC%9E%A5%20%EB%A6%AC%ED%94%84%ED%8A%B8%EA%B6%8C', '카테고리'),
  // ── 옥션
  T('t-auction-main', '옥션', '옥션 메인', 'https://www.auction.co.kr/', '메인', false),
  T('t-auction-allkill', '옥션', '옥션 올킬', 'https://www.auction.co.kr/n/allkill', '특가'),
  T('t-auction-q-ski', '옥션', '옥션 검색: 스키장 리프트권', 'https://www.auction.co.kr/n/search?keyword=%EC%8A%A4%ED%82%A4%EC%9E%A5%20%EB%A6%AC%ED%94%84%ED%8A%B8%EA%B6%8C', '카테고리'),
  // ── 11번가
  T('t-11st-main', '11번가', '11번가 메인', 'https://www.11st.co.kr/', '메인', false),
  T('t-11st-shocking', '11번가', '11번가 쇼킹딜', 'https://deal.11st.co.kr/browsing/DealAction.tmall?method=getShockingDealMain', '특가'),
  T('t-11st-q-ski', '11번가', '11번가 검색: 스키장 리프트권', 'https://search.11st.co.kr/Search.tmall?kwd=%EC%8A%A4%ED%82%A4%EC%9E%A5%20%EB%A6%AC%ED%94%84%ED%8A%B8%EA%B6%8C', '카테고리'),
  // ── 네이버쇼핑
  T('t-naver-main', '네이버쇼핑', '네이버쇼핑 메인', 'https://shopping.naver.com/', '메인', false),
  T('t-naver-q-ski', '네이버쇼핑', '네이버쇼핑 검색: 스키장 리프트권', 'https://search.shopping.naver.com/search/all?query=%EC%8A%A4%ED%82%A4%EC%9E%A5%20%EB%A6%AC%ED%94%84%ED%8A%B8%EA%B6%8C', '카테고리'),
  T('t-naver-q-water', '네이버쇼핑', '네이버쇼핑 검색: 워터파크 입장권', 'https://search.shopping.naver.com/search/all?query=%EC%9B%8C%ED%84%B0%ED%8C%8C%ED%81%AC%20%EC%9E%85%EC%9E%A5%EA%B6%8C', '카테고리'),
  // ── 쿠팡
  T('t-coupang-main', '쿠팡', '쿠팡 메인', 'https://www.coupang.com/', '메인', false),
  T('t-coupang-goldbox', '쿠팡', '쿠팡 골드박스', 'https://www.coupang.com/np/goldbox', '특가'),
  T('t-coupang-q-ski', '쿠팡', '쿠팡 검색: 스키장 리프트권', 'https://www.coupang.com/np/search?q=%EC%8A%A4%ED%82%A4%EC%9E%A5%20%EB%A6%AC%ED%94%84%ED%8A%B8%EA%B6%8C', '카테고리'),
  // ── 티몬·위메프 (서비스 중단으로 꺼 둠)
  T('t-tmon-main', '티몬', '티몬 메인', 'https://www.tmon.co.kr/', '메인', false),
  T('t-wemakeprice-main', '위메프', '위메프 메인', 'https://www.wemakeprice.com/', '메인', false),
  // ── 카카오톡 쇼핑
  T('t-kakao-main', '카카오톡 쇼핑', '카카오톡 쇼핑하기', 'https://store.kakao.com/', '메인', false),
  T('t-kakao-q-ski', '카카오톡 쇼핑', '카카오 쇼핑 검색: 스키장 리프트권', 'https://store.kakao.com/search/result/product?q=%EC%8A%A4%ED%82%A4%EC%9E%A5%20%EB%A6%AC%ED%94%84%ED%8A%B8%EA%B6%8C', '카테고리'),
  // ── SSG
  T('t-ssg-main', 'SSG', 'SSG 메인', 'https://www.ssg.com/', '메인', false),
  T('t-ssg-q-ski', 'SSG', 'SSG 검색: 스키장 리프트권', 'https://www.ssg.com/search.ssg?target=all&query=%EC%8A%A4%ED%82%A4%EC%9E%A5%20%EB%A6%AC%ED%94%84%ED%8A%B8%EA%B6%8C', '카테고리'),
  // ── 롯데ON
  T('t-lotteon-main', '롯데ON', '롯데ON 메인', 'https://www.lotteon.com/', '메인', false),
  T('t-lotteon-q-ski', '롯데ON', '롯데ON 검색: 스키장 리프트권', 'https://www.lotteon.com/search/search/search.ecn?render=search&platform=pc&q=%EC%8A%A4%ED%82%A4%EC%9E%A5%20%EB%A6%AC%ED%94%84%ED%8A%B8%EA%B6%8C', '카테고리'),
  // ── 인터파크(NOL)
  T('t-interpark-main', '인터파크(NOL)', '인터파크 메인', 'https://www.interpark.com/', '메인', false),
  T('t-interpark-leisure', '인터파크(NOL)', '인터파크 투어 레저·티켓', 'https://travel.interpark.com/leisure', '카테고리'),
  // ── 야놀자
  T('t-yanolja-main', '야놀자', '야놀자 메인', 'https://www.yanolja.com/', '메인', false),
  T('t-yanolja-leisure', '야놀자', '야놀자 레저·티켓', 'https://www.yanolja.com/leisure', '카테고리'),
  // ── 여기어때
  T('t-yeogi-main', '여기어때', '여기어때 메인', 'https://www.yeogi.com/', '메인', false),
  T('t-yeogi-leisure', '여기어때', '여기어때 레저·티켓', 'https://www.yeogi.com/leisure-ticket', '카테고리'),
  // ── 클룩·KKday
  T('t-klook-main', '클룩', '클룩 메인', 'https://www.klook.com/ko/', '메인', false),
  T('t-klook-q-vivaldi', '클룩', '클룩 검색: 비발디파크', 'https://www.klook.com/ko/search/result/?query=%EB%B9%84%EB%B0%9C%EB%94%94%ED%8C%8C%ED%81%AC', '카테고리'),
  T('t-kkday-main', 'KKday', 'KKday 메인', 'https://www.kkday.com/ko', '메인', false),
  T('t-kkday-q-ski', 'KKday', 'KKday 검색: 스키', 'https://www.kkday.com/ko/product/productlist?keyword=%EC%8A%A4%ED%82%A4', '카테고리'),
  // ── 경쟁사 이름 검색결과 (메인 채널 5곳 × 경쟁사 7곳) – 판매 중인 경쟁사 상품·가격을 가장 넓게 확인
  ...COMPETITOR_SEARCH(),
];
const SEED_VERSION = 4;

/** Vercel 등 서버리스에서는 브라우저 수집·로컬 저장이 불가 → 로컬 전용 */
export const isLocalRuntime = () => !process.env.VERCEL;

let lock: Promise<unknown> = Promise.resolve();

export async function readDb(): Promise<ExposureDb> {
  // 웹 버전: PC에서 보내 준 최신 데이터
  if (!isLocalRuntime()) {
    const { getSnapshot } = await import('../snapshot');
    const snap = await getSnapshot();
    return snap?.exposure ?? { version: 1, seedVersion: SEED_VERSION, targets: [], keywords: DEFAULT_KEYWORDS, filter: DEFAULT_FILTER, runs: [], exposures: [] };
  }
  try {
    const db = JSON.parse(await fs.readFile(DB_FILE, 'utf8')) as ExposureDb;
    db.keywords ??= DEFAULT_KEYWORDS;
    db.filter ??= DEFAULT_FILTER;
    // 새로 추가된 기본 채널을 기존 데이터에 합칩니다 (이미 있는 URL·수집 기록은 그대로 유지)
    if ((db.seedVersion ?? 1) < SEED_VERSION) {
      for (const t of DEFAULT_TARGETS) if (!db.targets.some((x) => x.id === t.id || x.url === t.url)) db.targets.push(t);
      // v3: 메인 대신 레저·티켓 카테고리/특가 페이지 위주로 수집 → 처음 등록된 기본 메인 페이지는 꺼 둠 (삭제하지 않음, 설정에서 다시 켤 수 있음)
      if ((db.seedVersion ?? 1) < 3) {
        for (const x of db.targets) {
          const d = DEFAULT_TARGETS.find((t) => t.id === x.id);
          if (d && d.pageType === '메인' && !d.enabled && x.url === d.url) x.enabled = false;
        }
      }
      db.seedVersion = SEED_VERSION;
    }
    return db;
  } catch {
    return { version: 1, seedVersion: SEED_VERSION, targets: DEFAULT_TARGETS, keywords: DEFAULT_KEYWORDS, filter: DEFAULT_FILTER, runs: [], exposures: [] };
  }
}

export async function writeDb(db: ExposureDb) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(db, null, 1), 'utf8');
  await fs.rename(tmp, DB_FILE);
}

/** 읽기-수정-쓰기를 순서대로 처리 */
export function updateDb<T>(fn: (db: ExposureDb) => T | Promise<T>): Promise<T> {
  const next = lock.then(async () => {
    const db = await readDb();
    const out = await fn(db);
    await writeDb(db);
    return out;
  });
  lock = next.catch(() => {});
  return next;
}

export const itemId = (it: { url: string | null; name: string | null }) => {
  if (it.url) {
    try {
      const u = new URL(it.url);
      const code = u.searchParams.get('goodscode') ?? u.searchParams.get('GoodsCode') ?? u.searchParams.get('goodsCode');
      if (code) return `${u.hostname}#${code}`;
      return u.hostname + u.pathname;
    } catch { /* noop */ }
  }
  return `name#${(it.name ?? '').replace(/\s+/g, '')}`;
};

/**
 * 수집 결과 반영: 신규 노출, 노출 종료, 순서 변동 감지
 *  - 페이지 수집이 '성공'했을 때만 기존 노출을 종료 처리 (실패·차단 시 판단 보류)
 */
export function applyRun(db: ExposureDb, run: CollectRun) {
  for (const e of db.exposures) e.newInLastRun = false;
  for (const p of run.pages) {
    const seen = new Set<string>();
    for (const it of p.items) {
      const key = `${p.targetId}|${itemId(it)}`;
      seen.add(key);
      const ex = db.exposures.find((e) => e.key === key);
      if (ex) {
        Object.assign(ex, {
          side: it.side, keyword: it.keyword, name: it.name, brand: it.brand, url: it.url, section: it.section,
          prevPositionOnPage: ex.active ? ex.positionOnPage : null,
          positionInSection: it.positionInSection, positionOnPage: it.positionOnPage, price: it.price, discountRate: it.discountRate,
          isAd: it.isAd, lastSeen: p.finishedAt, newInLastRun: !ex.active, active: true, endedAt: null, label: p.label, pageType: p.pageType,
        } satisfies Partial<Exposure>);
      } else {
        db.exposures.push({
          key, targetId: p.targetId, channel: p.channel, label: p.label, pageType: p.pageType, side: it.side, keyword: it.keyword,
          name: it.name, brand: it.brand, url: it.url, section: it.section, positionInSection: it.positionInSection,
          positionOnPage: it.positionOnPage, prevPositionOnPage: null, price: it.price, discountRate: it.discountRate, isAd: it.isAd,
          firstSeen: p.finishedAt, lastSeen: p.finishedAt, active: true, endedAt: null, newInLastRun: true,
        });
      }
    }
    if (p.status === 'success' || p.status === 'no_products') {
      for (const e of db.exposures) {
        if (e.targetId === p.targetId && e.active && !seen.has(e.key)) { e.active = false; e.endedAt = p.finishedAt; }
      }
    }
  }
  db.runs.unshift(run);
  db.runs = db.runs.slice(0, 400);
}

export type { PageRun };
