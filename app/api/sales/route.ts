import { NextResponse } from 'next/server';
import { isLocalRuntime, readDb } from '@/lib/exposure/store';
import { parseSalesFile } from '@/lib/sales/parse';
import { exposureByDay, readSales, writeSales } from '@/lib/sales/store';
import type { SalesDb } from '@/lib/sales/types';
import { checkTeamPassword, getSnapshot } from '@/lib/snapshot';
import { pushToWeb } from '@/lib/sync-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!isLocalRuntime()) {
    // 웹 버전: PC에서 공유한 판매 실적은 팀 비밀번호를 넣어야 보임
    const snap = await getSnapshot();
    const base = { local: false, shared: !!snap, syncedAt: snap?.syncedAt ?? null, hasSales: !!snap?.sales, passwordSet: !!process.env.TEAM_PASSWORD };
    if (!snap?.sales) return NextResponse.json({ ...base, sales: null, exposureDays: [] });
    if (!checkTeamPassword(req.headers.get('x-team-password'))) return NextResponse.json({ ...base, locked: true, sales: null, exposureDays: [] });
    return NextResponse.json({ ...base, sales: snap.sales, exposureDays: exposureByDay(snap.exposure) });
  }
  const [sales, db] = await Promise.all([readSales(), readDb()]);
  return NextResponse.json({ local: true, sales, exposureDays: exposureByDay(db) });
}

/** 데일리 판매 파일 올리기 (xlsx / csv / json). 파일에 있는 표만 바꾸고 없는 표는 기존 값을 유지합니다. */
export async function POST(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: '내부 판매 데이터는 PC에서 실행한 홈페이지에서만 올릴 수 있습니다.' }, { status: 400 });
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: '파일을 선택해 주세요.' }, { status: 400 });
  try {
    const r = await parseSalesFile(file.name, Buffer.from(await file.arrayBuffer()));
    if (!r.daily.length && !r.channels.length) {
      return NextResponse.json({ error: '파일에서 판매 표를 찾지 못했습니다. 첫 줄(헤더)에 날짜·시설·매출(금년)/매출(전년) 열이 있어야 합니다. [양식 내려받기]의 열 이름을 참고해 주세요.' }, { status: 422 });
    }
    const prev = await readSales();
    const daily = r.daily.length ? r.daily : prev?.daily ?? [];
    const channels = r.channels.length ? r.channels : prev?.channels ?? [];
    const facilities = r.meta?.facilities?.length ? r.meta.facilities : [...new Set(daily.map((d) => d.facility))];
    const next: SalesDb = {
      format: 'leisure-sales/v1',
      title: r.meta?.title || prev?.title || '온라인 판매 현황',
      source: r.meta?.source || file.name,
      note: r.meta?.note || prev?.note || '',
      facilities,
      daily,
      channels,
      importedAt: new Date().toISOString(),
      fileName: file.name,
    };
    await writeSales(next);
    const web = await pushToWeb('판매 파일 반영').catch(() => null);
    return NextResponse.json({ ok: true, found: r.found, daily: daily.length, channels: channels.length, kept: { daily: !r.daily.length && !!prev?.daily?.length, channels: !r.channels.length && !!prev?.channels?.length }, web });
  } catch (e) {
    return NextResponse.json({ error: `파일을 읽지 못했습니다: ${(e as Error).message}` }, { status: 422 });
  }
}

export async function DELETE() {
  if (!isLocalRuntime()) return NextResponse.json({ error: 'PC 버전에서만 가능합니다.' }, { status: 400 });
  await writeSales(null);
  return NextResponse.json({ ok: true });
}
