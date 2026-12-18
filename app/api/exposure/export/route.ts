import ExcelJS from 'exceljs';
import { readDb } from '@/lib/exposure/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SIDE = { own: '자사', competitor: '경쟁사' } as const;
const STATUS: Record<string, string> = { success: '수집 성공', no_products: '미발견(상품 카드 없음)', blocked: '접근 제한', failed: '수집 실패' };

export async function GET() {
  const db = await readDb();
  const wb = new ExcelJS.Workbook();
  const a = wb.addWorksheet('노출 현황');
  a.columns = [
    { header: '판매채널', key: 'channel', width: 10 }, { header: '등록 페이지', key: 'label', width: 18 }, { header: '페이지 유형', key: 'pageType', width: 10 },
    { header: '노출 구좌', key: 'section', width: 22 }, { header: '구좌 내 순서', key: 'pis', width: 10 }, { header: '페이지 내 순서', key: 'pop', width: 10 },
    { header: '구분', key: 'side', width: 8 }, { header: '키워드', key: 'keyword', width: 14 }, { header: '브랜드', key: 'brand', width: 16 }, { header: '상품명', key: 'name', width: 50 },
    { header: '판매가', key: 'price', width: 10 }, { header: '할인율(%)', key: 'dr', width: 9 }, { header: '광고 표시', key: 'ad', width: 8 },
    { header: '상세 URL', key: 'url', width: 40 }, { header: '최초 노출 확인', key: 'first', width: 20 }, { header: '최근 노출 확인', key: 'last', width: 20 }, { header: '노출 상태', key: 'status', width: 10 },
  ];
  for (const e of db.exposures) {
    a.addRow({ channel: e.channel, label: e.label, pageType: e.pageType, section: e.section, pis: e.positionInSection, pop: e.positionOnPage, side: SIDE[e.side], keyword: e.keyword, brand: e.brand, name: e.name, price: e.price, dr: e.discountRate, ad: e.isAd ? 'AD' : '', url: e.url, first: new Date(e.firstSeen).toLocaleString('ko-KR'), last: new Date(e.lastSeen).toLocaleString('ko-KR'), status: e.active ? '노출 중' : '노출 종료' });
  }
  const r = wb.addWorksheet('수집 이력');
  r.columns = [
    { header: '수집 시각', key: 't', width: 20 }, { header: '페이지', key: 'label', width: 18 }, { header: 'URL', key: 'url', width: 40 }, { header: '결과', key: 'st', width: 16 },
    { header: '사유', key: 'reason', width: 40 }, { header: '전체 상품', key: 'tot', width: 9 }, { header: '자사', key: 'own', width: 6 }, { header: '경쟁사', key: 'comp', width: 6 },
    { header: 'robots.txt', key: 'robots', width: 28 }, { header: '수집 조건', key: 'mode', width: 18 },
  ];
  for (const run of db.runs) for (const p of run.pages) {
    r.addRow({ t: new Date(p.finishedAt).toLocaleString('ko-KR'), label: p.label, url: p.url, st: STATUS[p.status] ?? p.status, reason: p.reason ?? '', tot: p.totalProducts, own: p.items.filter((i) => i.side === 'own').length, comp: p.items.filter((i) => i.side === 'competitor').length, robots: p.robots?.summary ?? '', mode: p.mode });
  }
  for (const ws of [a, r]) { ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }]; }
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent('노출모니터링_' + new Date().toISOString().slice(0, 10) + '.xlsx')}` } });
}
