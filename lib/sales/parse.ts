/**
 * 판매 파일 읽기
 *  - .json : 이 홈페이지 형식(leisure-sales/v1)
 *  - .xlsx : 헤더 이름으로 '일별 실적' 표와 '채널별 월매출' 표를 찾아 읽습니다 (시트 이름·열 순서 무관)
 *  - .csv  : 일별 실적 표 1개
 * 숫자가 비어 있으면 '값 없음'(null)으로 두고, 0과 구분합니다. 값을 추정해서 채우지 않습니다.
 */
import ExcelJS from 'exceljs';
import type { SalesChannelMonth, SalesDaily, SalesDb } from './types';

const WD = '일월화수목금토';
const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, '').replace(/[()（）\[\]]/g, '');

function cellValue(v: unknown): unknown {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('result' in o) return o.result;
    if ('richText' in o) return (o.richText as { text: string }[]).map((t) => t.text).join('');
    if ('text' in o) return o.text;
  }
  return v;
}

function toDate(v: unknown): string | null {
  v = cellValue(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' && v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = String(v ?? '').trim();
  const m = s.match(/(20\d{2})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null;
}

function toMonth(v: unknown): string | null {
  v = cellValue(v);
  if (v instanceof Date) return v.toISOString().slice(0, 7);
  const s = String(v ?? '').trim();
  const m = s.match(/(20\d{2})[-./년\s]*(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}` : null;
}

function toNum(v: unknown): number | null {
  v = cellValue(v);
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/[,원\s]/g, '');
  if (s === '' || s === '-' || s === '—') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const shiftYear = (d: string, by: number) => `${+d.slice(0, 4) + by}${d.slice(4)}`;

type Col = Record<string, number>;
const DAILY_RULES: [string, (h: string) => boolean][] = [
  ['lyDate', (h) => /전년(일자|날짜|일)$/.test(h) || h === '전년일자'],
  ['date', (h) => /^(날짜|일자|판매일|일)$/.test(h) || (/(날짜|일자)/.test(h) && !/전년/.test(h))],
  ['weekday', (h) => /^요일$/.test(h)],
  ['schedule', (h) => /(판매일정|일정|이벤트)/.test(h)],
  ['facility', (h) => /^(시설|시설명|상품군|구분)$/.test(h)],
  ['qtyTy', (h) => /(수량|매수)/.test(h) && /(금년|당해|올해|TY)/i.test(h)],
  ['qtyLy', (h) => /(수량|매수)/.test(h) && /(전년|LY)/i.test(h)],
  ['revTy', (h) => /(매출|금액)/.test(h) && /(금년|당해|올해|TY)/i.test(h)],
  ['revLy', (h) => /(매출|금액)/.test(h) && /(전년|LY)/i.test(h)],
];
const CH_RULES: [string, (h: string) => boolean][] = [
  ['season', (h) => /^(시즌|구분|연도구분)$/.test(h)],
  ['month', (h) => /^(월|년월|기준월|판매월)$/.test(h)],
  ['facility', (h) => /^(시설|시설명|상품군)$/.test(h)],
  ['channel', (h) => /^(채널|판매채널|채널명)$/.test(h)],
  ['revTy', (h) => /(매출|금액)/.test(h) && /(금년|당해|올해|TY)/i.test(h)],
  ['revLy', (h) => /(매출|금액)/.test(h) && /(전년|LY)/i.test(h)],
  ['revenue', (h) => /^(매출|매출액|금액|매출원)$/.test(h)],
];

function mapHeader(row: unknown[], rules: [string, (h: string) => boolean][]): Col {
  const col: Col = {};
  row.forEach((v, i) => {
    const h = clean(cellValue(v));
    if (!h) return;
    for (const [k, test] of rules) if (col[k] == null && test(h)) { col[k] = i; break; }
  });
  return col;
}

function readDaily(rows: unknown[][], col: Col, start: number): SalesDaily[] {
  const out: SalesDaily[] = [];
  for (let r = start; r < rows.length; r++) {
    const row = rows[r];
    const date = toDate(row[col.date]);
    const facility = String(cellValue(row[col.facility]) ?? '').trim();
    if (!date || !facility || /합계|소계|총계/.test(facility)) continue;
    out.push({
      date,
      weekday: String(cellValue(row[col.weekday]) ?? '').trim() || WD[new Date(date + 'T00:00:00Z').getUTCDay()],
      schedule: col.schedule != null ? String(cellValue(row[col.schedule]) ?? '').trim() : '',
      lyDate: (col.lyDate != null && toDate(row[col.lyDate])) || shiftYear(date, -1),
      facility,
      qtyTy: col.qtyTy != null ? toNum(row[col.qtyTy]) : null,
      qtyLy: col.qtyLy != null ? toNum(row[col.qtyLy]) : null,
      revTy: col.revTy != null ? toNum(row[col.revTy]) : null,
      revLy: col.revLy != null ? toNum(row[col.revLy]) : null,
    });
  }
  return out;
}

function readChannels(rows: unknown[][], col: Col, start: number): SalesChannelMonth[] {
  const out: SalesChannelMonth[] = [];
  for (let r = start; r < rows.length; r++) {
    const row = rows[r];
    const month = toMonth(row[col.month]);
    const channel = String(cellValue(row[col.channel]) ?? '').trim();
    const facility = col.facility != null ? String(cellValue(row[col.facility]) ?? '').trim() : '전체';
    if (!month || !channel || /합계|소계|총계/.test(channel)) continue;
    if (col.revenue != null) {
      const v = toNum(row[col.revenue]);
      if (v == null) continue;
      const s = clean(cellValue(row[col.season]));
      const season: 'ty' | 'ly' = /(전년|LY|^1$)/i.test(s) ? 'ly' : 'ty';
      out.push({ season, month, facility, channel, revenue: v });
    } else {
      // 금년·전년 매출이 한 줄에 있는 표: 월은 금년 기준, 전년은 1년 전 같은 달
      const ty = toNum(row[col.revTy]); const ly = toNum(row[col.revLy]);
      if (ty != null) out.push({ season: 'ty', month, facility, channel, revenue: ty });
      if (ly != null) out.push({ season: 'ly', month: shiftYear(month, -1), facility, channel, revenue: ly });
    }
  }
  return out;
}

function scanTables(rows: unknown[][]) {
  let daily: SalesDaily[] = [];
  let channels: SalesChannelMonth[] = [];
  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const d = mapHeader(rows[r], DAILY_RULES);
    if (!daily.length && d.date != null && d.facility != null && (d.revTy != null || d.revLy != null)) daily = readDaily(rows, d, r + 1);
    const c = mapHeader(rows[r], CH_RULES);
    if (!channels.length && c.month != null && c.channel != null && (c.revenue != null || c.revTy != null || c.revLy != null)) channels = readChannels(rows, c, r + 1);
  }
  return { daily, channels };
}

function parseCsv(text: string): unknown[][] {
  const rows: unknown[][] = [];
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells: string[] = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { cells.push(cur); cur = ''; } else cur += ch;
    }
    cells.push(cur); rows.push(cells);
  }
  return rows;
}

export interface ParseResult { daily: SalesDaily[]; channels: SalesChannelMonth[]; meta?: Partial<SalesDb>; found: string[] }

export async function parseSalesFile(name: string, buf: Buffer): Promise<ParseResult> {
  const lower = name.toLowerCase();
  if (lower.endsWith('.json')) {
    const j = JSON.parse(buf.toString('utf8')) as SalesDb;
    if (j.format !== 'leisure-sales/v1' || !Array.isArray(j.daily)) throw new Error('이 홈페이지에서 쓰는 판매 데이터 JSON 형식이 아닙니다.');
    return { daily: j.daily, channels: j.channels ?? [], meta: { title: j.title, source: j.source, note: j.note, facilities: j.facilities }, found: ['JSON'] };
  }
  if (lower.endsWith('.csv')) {
    const t = scanTables(parseCsv(buf.toString('utf8')));
    return { ...t, found: ['CSV'] };
  }
  if (!lower.endsWith('.xlsx')) throw new Error('xlsx, csv, json 파일만 올릴 수 있습니다. (xls 파일은 엑셀에서 xlsx로 다시 저장해 주세요)');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  let daily: SalesDaily[] = []; let channels: SalesChannelMonth[] = []; const found: string[] = [];
  wb.eachSheet((ws) => {
    const rows: unknown[][] = [];
    ws.eachRow({ includeEmpty: true }, (row, i) => { rows[i - 1] = (row.values as unknown[]).slice(1); });
    for (let i = 0; i < rows.length; i++) rows[i] ??= [];
    const t = scanTables(rows);
    if (!daily.length && t.daily.length) { daily = t.daily; found.push(`${ws.name}(일별 ${t.daily.length}행)`); }
    if (!channels.length && t.channels.length) { channels = t.channels; found.push(`${ws.name}(채널별 ${t.channels.length}행)`); }
  });
  return { daily, channels, found };
}
