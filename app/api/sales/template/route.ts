import ExcelJS from 'exceljs';
import { isLocalRuntime } from '@/lib/exposure/store';
import { readSales } from '@/lib/sales/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** 업로드 양식 (filled=1 이면 지금 저장된 판매 데이터를 같은 양식으로 내려받기) */
export async function GET(req: Request) {
  const filled = new URL(req.url).searchParams.get('filled') === '1' && isLocalRuntime();
  const sales = filled ? await readSales() : null;
  const wb = new ExcelJS.Workbook();
  const d = wb.addWorksheet('일별 실적');
  d.columns = [
    { header: '날짜', key: 'date', width: 12 }, { header: '요일', key: 'weekday', width: 6 }, { header: '판매일정', key: 'schedule', width: 14 },
    { header: '전년일자', key: 'lyDate', width: 12 }, { header: '시설', key: 'facility', width: 16 },
    { header: '수량(금년)', key: 'qtyTy', width: 11 }, { header: '수량(전년)', key: 'qtyLy', width: 11 },
    { header: '매출(금년)', key: 'revTy', width: 14 }, { header: '매출(전년)', key: 'revLy', width: 14 },
  ];
  for (const r of sales?.daily ?? []) d.addRow(r);
  const c = wb.addWorksheet('채널별 월매출');
  c.columns = [
    { header: '시즌', key: 'season', width: 8 }, { header: '월', key: 'month', width: 10 }, { header: '시설', key: 'facility', width: 16 },
    { header: '채널', key: 'channel', width: 16 }, { header: '매출', key: 'revenue', width: 14 },
  ];
  for (const r of sales?.channels ?? []) c.addRow({ ...r, season: r.season === 'ty' ? '금년' : '전년' });
  for (const ws of [d, c]) { ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }]; }
  const g = wb.addWorksheet('작성 방법');
  [
    '1. [일별 실적] 시트: 날짜·시설별로 한 줄씩 적습니다. 날짜는 2026-12-18 형식, 금액은 원 단위(VAT 제외)입니다.',
    '2. 판매일정 칸에는 그날 진행한 채널 행사(예: NOL, 전채널(오픈), 쿠팡, 네이버, 지마켓)를 적으면 노출 수집 결과와 연결됩니다.',
    '3. 아직 실적이 없는 날은 금년 칸을 비워 두세요. 빈칸은 "값 없음", 0은 "실적 0"으로 구분합니다.',
    '4. [채널별 월매출] 시트: 시즌(금년/전년)·월(2026-12)·시설·채널·매출을 한 줄씩 적습니다. 없으면 생략해도 됩니다.',
    '5. 원본 「동계 온라인영업 데일리 판매 현황」 파일은 양식으로 옮기지 않고 그대로 올리면 됩니다 ([일별 실적 현황]·[채널별] 시트를 자동으로 읽음).',
    '6. 올린 파일은 PC의 local-data 폴더에만 저장되며 GitHub·웹 배포판에는 올라가지 않습니다.',
  ].forEach((t) => g.addRow([t]));
  g.getColumn(1).width = 110;
  const buf = await wb.xlsx.writeBuffer();
  const name = encodeURIComponent(filled ? '판매데이터_현재.xlsx' : '판매데이터_업로드_양식.xlsx');
  return new Response(buf as ArrayBuffer, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename*=UTF-8''${name}` } });
}
