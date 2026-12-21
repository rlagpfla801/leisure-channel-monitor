# 레저시설 온라인 판매채널 및 특가 모니터링 대시보드

비발디파크 레저영업용 온라인 유통 모니터링 솔루션입니다.

- **우리 시설 노출 모니터링**: G마켓 등 특정 채널에 특가 공급한 상품이 다른 오픈마켓·종합몰·여행 플랫폼에 어떻게 재노출되는지 추적합니다. 공급가 대비 가격 차이, 공급가 미만 판매 강조, 채널별 최저가, 중복 노출, 공급 이후 신규 노출 채널 수를 보여줍니다.
- **경쟁시설 가격 모니터링**: 시설명을 입력하면 채널별 가격·옵션·판매처·할인율을 조사하고, 옵션(권종·대인/소인·이용일·인원)이 같은 상품끼리 비교합니다.
- **판매채널별 분석 / 가격 변동 이력 / 모니터링 설정**
- 검색·필터(시설·상품·채널·가격범위·옵션·이용기간·판매자·수집일), 정렬(가격·최신·채널·할인율), 엑셀 다운로드, 이미지 썸네일·판매 링크

> API 키를 넣기 전에는 모든 화면이 **'샘플 데이터'** 배지가 붙은 가상 데이터로 동작합니다. 실제 가격이 아닙니다.

---

## 노출 구좌 모니터링 (PC 실행 · Playwright)

채널 페이지(메인·카테고리·특가·기획전)를 직접 등록하고, 실제 Chromium 브라우저로 열어 자사·경쟁사 상품의 **노출 구좌·순서·가격**을 수집합니다. 외부 API·API 키가 필요 없습니다.

1. [Node.js LTS](https://nodejs.org/ko) 설치
2. 폴더의 `홈페이지_실행.bat`(Windows) / `홈페이지_실행.command`(Mac) 더블클릭 → 처음엔 설치·빌드로 몇 분 소요
3. 브라우저에서 `http://localhost:3000/exposure` → **URL·키워드·필터 설정** 탭에서 URL·키워드 관리 → **데이터 수집**

- 저장: `local-data/exposure-db.json`, 화면 캡처 `local-data/shots/`
- 수집 원칙: 사용자가 버튼을 누를 때만 실행(예약 실행 없음), 페이지 사이 3초 대기, 비로그인 새 브라우저, 차단·보안 확인 화면이면 우회하지 않고 중단 후 사유 기록. 결과는 수집 성공 / 미발견 / 접근 제한 / 수집 실패로 구분.
- 웹 배포판(Vercel)은 서버리스라 브라우저를 띄울 수 없어 수집 버튼이 비활성화됩니다. 서버 배포는 Playwright가 설치된 상시 서버(예: Render·Railway·사내 PC)에서 `npm run build && npm start`로 가능합니다.
- 사이트 전용 추출 규칙은 `collector/sites/`에 모듈로 추가합니다 (현재: G마켓 + 범용).
- 수집 단독 테스트: `수집테스트_실행.bat` (G마켓 메인·여행 → HTML 리포트)

## 1. 로컬 실행

```bash
npm install
cp .env.example .env.local   # 키는 나중에 입력해도 됩니다
npm run dev                   # http://localhost:3000
```

Node.js 20 이상이 필요합니다.

## 2. 데이터 수집 구조

| 채널 | 수집 방식 | 필요한 환경변수 |
|---|---|---|
| 네이버쇼핑(스마트스토어), G마켓, 옥션, SSG, 롯데ON, 인터파크, 티몬, 위메프, 기타 판매처 | **NAVER API HUB 검색** (웹문서·블로그·카페글). 링크 도메인·본문으로 채널 식별, 가격은 요약문에서 추출 → 모두 '추정'. ※ 네이버 쇼핑 검색 API는 2026-07-31 종료 | `NAVER_API_HUB_CLIENT_ID`, `NAVER_API_HUB_CLIENT_SECRET` |
| 11번가 | 11번가 오픈API + 웹 검색 탐지 | `ELEVENST_API_KEY` |
| 쿠팡 | 쿠팡 파트너스 Open API + 웹 검색 탐지 | `COUPANG_ACCESS_KEY`, `COUPANG_SECRET_KEY` |
| 클룩, KKday | 제휴(어필리에이트/파트너) API – 계약 후 엔드포인트 발급 | `KLOOK_*`, `KKDAY_*` |
| 카카오톡 쇼핑, 야놀자, 여기어때 | 공개 상품검색 API 없음 → **'수집 불가'로 표시** | – |

원칙
- 공식 검색·쇼핑 API와 제휴 데이터만 사용합니다. 로그인·권한이 필요한 페이지나 약관상 금지된 크롤링은 하지 않습니다.
- 수집 경로가 없는 채널은 화면에 '수집 불가'와 사유를 표시합니다.
- 모든 레코드에 `origin`(`live` 실제 수집 / `sample` 샘플)을 저장해 화면과 엑셀에서 구분합니다.
- 판매 링크는 API가 주는 상품 상세페이지 링크를 사용합니다(검색 결과 페이지 링크면 '추정'으로 낮춤).

### 확인된 노출 vs 추정 유사상품
`lib/matching.ts`에서 상품명에 시설명(별칭 포함)이 있는지, 키워드 토큰이 얼마나 일치하는지, 권종·연령 옵션이 기준 상품과 같은지로 0~100점을 매깁니다. 75점 이상이면 **확인된 노출**, 미만이면 **추정 유사상품**, 시설명이 없으면 제외합니다.

### 동일 상품 판별 / 중복 제거
- 옵션 키 = `권종|연령|이용일|인원` (예: `종일권|대인|주중|1인`). 가격 비교는 옵션 키가 같은 상품끼리만 합니다.
- 같은 채널의 같은 외부 상품 ID(또는 판매자+옵션+가격)는 1건으로 합칩니다.
- 같은 판매자가 같은 옵션 상품을 여러 채널에 올리면 **중복 노출**로 표시합니다.

### 새 채널 추가
`lib/collectors/`에 `Collector`(`search(query) → RawItem[]`)를 구현하고 `lib/collectors/index.ts`의 `COLLECTORS`에 넣으면 됩니다.

## 3. 데이터베이스 (Supabase)

1. https://supabase.com 에서 프로젝트 생성
2. SQL Editor에서 `supabase/schema.sql` 실행
3. Project Settings > API에서 URL과 `service_role` 키를 `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`에 입력

테이블: `channels`, `supply_targets`(공급 상품), `listings`(수집 상품 최신 상태), `price_history`(가격 이력), `price_changes`(변동 뷰), `collection_runs`(수집 로그), `monitor_settings`.

Supabase를 연결하지 않으면 서버 메모리에 임시 저장되며 재시작 시 초기화됩니다.

## 4. 배포 (Vercel)

1. 이 폴더를 GitHub 저장소에 올립니다.
2. https://vercel.com/new 에서 저장소를 Import합니다(프레임워크 자동 인식: Next.js).
3. Settings > Environment Variables에 `.env.example`의 값을 입력합니다. `CRON_SECRET`은 임의의 긴 문자열로 지정합니다.
4. Deploy.

## 5. 자동 수집 (주기 실행)

- `vercel.json`에 매일 09:00(KST) `/api/cron/collect` 호출이 설정돼 있습니다. Vercel이 `Authorization: Bearer $CRON_SECRET`을 자동으로 붙입니다.
- 더 자주(1·3·6·12시간) 수집하려면 `.github/workflows/collect.yml`(매시간 호출)을 사용하고, GitHub 저장소 Secrets에 `APP_URL`, `CRON_SECRET`을 등록하세요. 실제 수집 여부는 '모니터링 설정 > 수집 간격'으로 결정됩니다.
- 수동 실행: `curl -H "Authorization: Bearer <CRON_SECRET>" "https://<도메인>/api/cron/collect?force=1"`
- 수집 대상: 등록된 공급 상품(추적 저장한 항목) + 설정의 경쟁시설 목록.

## 6. 운영 팁

- NAVER API HUB 검색 API는 하루 25,000회 한도입니다. 1회 수집 = 키워드당 최대 6회 호출(웹·블로그·카페 × 2페이지)이므로 여유가 큽니다.
- 쿠팡 파트너스 링크를 외부에 공유할 때는 파트너스 활동 고지 의무가 있을 수 있습니다.
- 티몬·위메프는 서비스 운영 상태를 주기적으로 확인하세요.
- 야놀자·여기어때·카카오는 제휴(데이터 제공) 계약이 생기면 `lib/collectors/partners.ts` 형태로 수집기를 추가할 수 있습니다.

## 폴더 구조

```
app/                 화면(대시보드, own, competitor, channels, history, settings) + API 라우트
  api/search         시설·상품 검색 (실제 수집 또는 샘플)
  api/cron/collect   주기 자동 수집
  api/export         엑셀(.xlsx) 다운로드
components/          표·차트·공통 UI
lib/collectors/      채널별 수집기 (네이버, 11번가, 쿠팡, 제휴)
lib/matching.ts      옵션 파싱, 확인/추정 판정, 중복 키
lib/analysis.ts      채널·옵션·시설별 통계, 가격 변동 계산
lib/store.ts         저장소 (Supabase 또는 메모리)
lib/sample-data.ts   샘플 데이터 (화면 시연용)
supabase/schema.sql  DB 스키마
```

> 참고: Vercel 무료(Hobby) 플랜은 비공개 저장소에서 프로젝트 소유자 본인 GitHub 계정으로 작성된 커밋만 자동 배포합니다.

### 판매 실적 연계 (PC 버전)
- 왼쪽 메뉴 **데일리 판매 실적 > 판매 실적 현황**에서 데일리 판매 파일(xlsx·csv·json)을 올립니다.
- 첫 줄 열 이름(날짜, 판매일정, 시설, 수량(금년/전년), 매출(금년/전년) / 시즌, 월, 시설, 채널, 매출)으로 표를 찾습니다. [양식] 버튼으로 양식을 받을 수 있습니다.
- 판매 데이터는 `local-data/sales-db.json`에만 저장되며 GitHub·웹 배포판에는 올라가지 않습니다.
- 노출수·클릭수·전환율은 제공되지 않아 계산하지 않습니다. 같은 날짜의 매출과 노출 수집 결과를 나란히 보여 줄 뿐입니다.

### 사이트별 가격 확인 링크 (PC 버전)
- [가격 수집 설정] 맨 위에서 채널(야놀자·롯데ON·쿠팡·네이버플레이스·G마켓 등)·시설·링크를 등록하고 [가격 수집]을 누릅니다.
- 가격은 JSON-LD → 메타 정보 → 화면의 큰 가격 순으로 찾고, 목록 페이지는 시설명이 들어간 상품만 남깁니다. iframe(네이버플레이스) 안도 확인합니다.
- 결과는 `local-data/price-links.json`에 저장되고 대시보드·경쟁시설·우리 시설·가격 변동 이력에 반영됩니다. 가격을 못 찾으면 값을 만들지 않습니다.

### 팀 공유 (웹 버전 자동 반영)
1. Vercel 프로젝트 > Storage > Create > **Blob** 만들고 이 프로젝트에 연결 (BLOB_READ_WRITE_TOKEN 자동 추가)
2. Vercel 프로젝트 > Settings > Environment Variables 에 `SYNC_TOKEN`(공유 비밀번호), `TEAM_PASSWORD`(판매 실적 열람 비밀번호) 추가 후 Redeploy
3. PC 버전 [가격 수집 설정 > 팀 공유]에 같은 SYNC_TOKEN 입력 → 저장
- 이후 노출 수집·가격 수집·판매 파일 업로드가 끝날 때마다 웹에 자동 반영됩니다. 화면 캡처는 웹으로 보내지 않습니다.
