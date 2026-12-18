-- ════════════════════════════════════════════════════════════
-- 레저시설 온라인 판매채널 모니터링 – DB 스키마 (Supabase / PostgreSQL)
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 실행하세요.
-- ════════════════════════════════════════════════════════════

-- 판매채널 마스터
create table if not exists channels (
  id            text primary key,              -- gmarket, auction, 11st, naver ...
  name          text not null,
  channel_type  text not null,                 -- 오픈마켓 / 가격비교 / 종합몰 / 여행·레저 ...
  collect_method text not null check (collect_method in ('naver_api','official_api','partner_api','unavailable')),
  note          text
);

insert into channels (id, name, channel_type, collect_method, note) values
  ('gmarket','G마켓','오픈마켓','naver_api',null),
  ('auction','옥션','오픈마켓','naver_api',null),
  ('11st','11번가','오픈마켓','official_api','11번가 오픈API'),
  ('naver','네이버쇼핑','가격비교','naver_api','스마트스토어 포함'),
  ('coupang','쿠팡','오픈마켓','official_api','쿠팡 파트너스 API'),
  ('tmon','티몬','소셜커머스','naver_api',null),
  ('wemakeprice','위메프','소셜커머스','naver_api',null),
  ('kakao','카카오톡 쇼핑','종합몰','unavailable','공개 API 없음'),
  ('ssg','SSG','종합몰','naver_api',null),
  ('lotteon','롯데ON','종합몰','naver_api',null),
  ('interpark','인터파크','여행·레저','naver_api',null),
  ('yanolja','야놀자','여행·레저','unavailable','제휴 데이터 필요'),
  ('yeogi','여기어때','여행·레저','unavailable','제휴 데이터 필요'),
  ('klook','클룩','여행·레저','partner_api','어필리에이트 API'),
  ('kkday','KKday','여행·레저','partner_api','파트너 API'),
  ('etc','기타 판매처','기타','naver_api',null)
on conflict (id) do nothing;

-- 우리 시설 특가 공급 내역 (노출 추적 대상)
create table if not exists supply_targets (
  id              uuid primary key default gen_random_uuid(),
  facility        text not null,
  product_name    text not null,
  supply_channel  text not null references channels(id),
  supply_price    integer not null,
  keyword         text not null,
  started_at      date not null default current_date,
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);

-- 수집된 판매 상품 (채널별 1행, 최신 상태)
create table if not exists listings (
  id              text primary key,            -- 채널+외부상품ID 기반 결정적 ID
  facility        text not null,
  channel         text not null references channels(id),
  title           text not null,
  price           integer not null,
  original_price  integer,
  options         jsonb not null default '{}', -- {ticketType, ageGroup, dayType, bundle, season}
  option_key      text not null,               -- 옵션 기준 동일상품 비교 키
  usage_period    text,
  conditions      text,
  image_url       text,
  url             text not null,
  seller          text,
  collected_at    timestamptz not null default now(),
  status          text not null default '판매 중' check (status in ('판매 중','판매 종료','확인 불가')),
  match_type      text not null check (match_type in ('확인됨','추정')),
  match_score     smallint not null default 0,
  origin          text not null default 'live' check (origin in ('live','sample')),
  external_id     text,
  dedup_key       text not null,
  verification    text                         -- page | snippet | robots_blocked | no_data | failed | api
);
alter table listings add column if not exists verification text;
create index if not exists listings_facility_idx on listings (facility);
create index if not exists listings_channel_idx  on listings (channel);
create index if not exists listings_option_idx   on listings (facility, option_key);
create index if not exists listings_dedup_idx    on listings (dedup_key);

-- 가격 이력 (수집할 때마다 1행 추가)
create table if not exists price_history (
  id           bigserial primary key,
  listing_id   text not null references listings(id) on delete cascade,
  facility     text not null,
  channel      text not null,
  option_key   text not null,
  price        integer not null,
  collected_at timestamptz not null default now(),
  origin       text not null default 'live'
);
create index if not exists price_history_listing_idx on price_history (listing_id, collected_at);
create index if not exists price_history_facility_idx on price_history (facility, collected_at);

-- 가격 변동 감지 뷰: 직전 수집가 대비 인상/인하
create or replace view price_changes as
select * from (
  select ph.listing_id, ph.facility, ph.channel, ph.option_key, ph.collected_at, ph.price,
         lag(ph.price) over (partition by ph.listing_id order by ph.collected_at) as prev_price
  from price_history ph
) t
where prev_price is not null and prev_price <> price;

-- 수집 실행 로그
create table if not exists collection_runs (
  id          bigserial primary key,
  facility    text not null,
  keyword     text not null,
  found_count integer not null default 0,
  errors      jsonb not null default '[]',
  ran_at      timestamptz not null default now()
);

-- 모니터링 설정 (단일 행)
create table if not exists monitor_settings (
  id                    smallint primary key default 1 check (id = 1),
  facilities            text[] not null default '{비발디파크}',
  competitor_facilities text[] not null default '{캐리비안베이,롯데월드 어드벤처,에버랜드,서울랜드,웅진플레이도시,테르메덴,아쿠아필드}',
  enabled_channels      text[] not null default '{gmarket,auction,11st,naver,coupang,tmon,wemakeprice,kakao,ssg,lotteon,interpark,yanolja,yeogi,klook,kkday,etc}',
  interval_hours        integer not null default 24
);
insert into monitor_settings (id) values (1) on conflict (id) do nothing;

-- 보안: 서버(Service Role Key)에서만 접근. 브라우저 직접 접근 차단.
alter table channels         enable row level security;
alter table supply_targets   enable row level security;
alter table listings         enable row level security;
alter table price_history    enable row level security;
alter table collection_runs  enable row level security;
alter table monitor_settings enable row level security;
