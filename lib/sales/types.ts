/** 내부 판매 실적 (사용자가 올린 데일리 판매 파일 기준) – 노출 데이터와 날짜·채널로 연계 */
export interface SalesDaily {
  date: string;          // YYYY-MM-DD (금년 날짜)
  weekday: string;
  schedule: string;      // 판매 일정 (예: 미판매, NOL, 전채널(오픈), 쿠팡, 네이버, 지마켓)
  lyDate: string;        // 비교할 전년 일자
  facility: string;
  qtyTy: number | null;  // 판매 수량 금년 (null = 값 없음, 0 = 실적 0)
  qtyLy: number | null;
  revTy: number | null;  // 매출 금년 (원, VAT 제외)
  revLy: number | null;
}

export interface SalesChannelMonth {
  season: 'ty' | 'ly';   // 금년 / 전년
  month: string;         // YYYY-MM
  facility: string;
  channel: string;
  revenue: number;
}

export interface SalesDb {
  format: 'leisure-sales/v1';
  title: string;
  source: string;
  note: string;
  facilities: string[];
  daily: SalesDaily[];
  channels: SalesChannelMonth[];
  importedAt?: string;
  fileName?: string;
}

/** 수집 실행 결과를 날짜·채널별로 묶은 노출 집계 (판매 일정과 비교용) */
export interface ExposureDay { date: string; channel: string; ownItems: number; compItems: number; pages: number; failedPages: number }
