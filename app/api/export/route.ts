import ExcelJS from 'exceljs';
import { channelName } from '@/lib/channels';
import { discountRate, optionLabel } from '@/lib/matching';
import type { Listing } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** 화면에 표시된 결과를 엑셀(.xlsx)로 내려받기 */
export async function POST(req: Request) {
  const { rows, supplyPrice, title } = (await req.json()) as { rows: Listing[]; supplyPrice?: number; title?: string };
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('판매현황');
  ws.columns = [
    { header: '데이터 구분', key: 'origin', width: 12 },
    { header: '노출 구분', key: 'match', width: 10 },
    { header: '시설명', key: 'facility', width: 16 },
    { header: '판매채널', key: 'channel', width: 12 },
    { header: '상품명', key: 'title', width: 48 },
    { header: '판매가격', key: 'price', width: 12 },
    { header: '정상가격', key: 'original', width: 12 },
    { header: '할인율(%)', key: 'discount', width: 10 },
    ...(supplyPrice ? [{ header: '공급가 대비 차이', key: 'gap', width: 14 }] : []),
    { header: '옵션', key: 'options', width: 26 },
    { header: '사용기간', key: 'period', width: 24 },
    { header: '이용조건', key: 'conditions', width: 20 },
    { header: '판매자', key: 'seller', width: 16 },
    { header: '노출 상태', key: 'status', width: 10 },
    { header: '수집일시', key: 'collectedAt', width: 20 },
    { header: '판매 링크', key: 'url', width: 50 },
    { header: '이미지 URL', key: 'image', width: 40 },
  ];
  rows.forEach((l) => {
    ws.addRow({
      origin: l.origin === 'sample' ? '샘플 데이터' : '실제 수집', match: l.matchType, facility: l.facility, channel: channelName(l.channel),
      title: l.title, price: l.price, original: l.originalPrice ?? '', discount: discountRate(l.price, l.originalPrice) ?? '',
      gap: supplyPrice ? l.price - supplyPrice : undefined, options: optionLabel(l.options), period: l.usagePeriod ?? '', conditions: l.conditions ?? '',
      seller: l.seller ?? '', status: l.status, collectedAt: new Date(l.collectedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }),
      url: l.url.startsWith('http') ? { text: l.url, hyperlink: l.url } : l.url, image: l.imageUrl?.startsWith('http') ? l.imageUrl : '',
    });
  });
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ['price', 'original', ...(supplyPrice ? ['gap'] : [])].forEach((k) => { ws.getColumn(k).numFmt = '#,##0'; });
  const buf = await wb.xlsx.writeBuffer();
  const name = encodeURIComponent(`${title ?? '판매현황'}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${name}`,
    },
  });
}
