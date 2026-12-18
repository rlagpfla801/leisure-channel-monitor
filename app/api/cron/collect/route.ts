/**
 * 주기 자동 수집 엔드포인트.
 * Vercel Cron(vercel.json)이 매일 호출하며, Authorization: Bearer ${CRON_SECRET} 로 보호됩니다.
 * 우리 시설 공급 상품(supply_targets) + 경쟁시설 목록(monitor_settings)을 순서대로 수집해 가격 이력을 쌓습니다.
 */
import { NextResponse } from 'next/server';
import { anyCollectorReady } from '@/lib/collectors';
import { searchFacility } from '@/lib/search';
import { getLastRunAt, getSettings, getTargets } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!anyCollectorReady()) return NextResponse.json({ skipped: '수집 API 키가 설정되지 않았습니다.' });
  const [targets, settings, lastRun] = await Promise.all([getTargets(), getSettings(), getLastRunAt()]);
  const force = new URL(req.url).searchParams.get('force') === '1';
  if (!force && lastRun && Date.now() - new Date(lastRun).getTime() < settings.intervalHours * 3600_000 - 5 * 60_000) {
    return NextResponse.json({ skipped: `수집 주기(${settings.intervalHours}시간) 미도래`, lastRun });
  }
  const jobs = [
    ...targets.filter((t) => t.active).map((t) => ({ facility: t.facility, keyword: t.keyword, productName: t.productName })),
    ...settings.competitorFacilities.map((f) => ({ facility: f, keyword: f, productName: undefined })),
  ];
  const report: { facility: string; keyword: string; found: number; errors: number }[] = [];
  for (const j of jobs) {
    const r = await searchFacility({ facility: j.facility, keyword: j.keyword, referenceTitle: j.productName, channels: settings.enabledChannels });
    report.push({ facility: j.facility, keyword: j.keyword, found: r.listings.length, errors: r.errors.length });
    await new Promise((res) => setTimeout(res, 300)); // API 호출 간격
  }
  return NextResponse.json({ ranAt: new Date().toISOString(), report });
}
