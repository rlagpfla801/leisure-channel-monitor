import { NextResponse } from 'next/server';
import { isLocalRuntime, passesFilter, updateDb } from '@/lib/exposure/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const cleanList = (a: unknown) => [...new Set((Array.isArray(a) ? a : []).map((s) => String(s).trim()).filter(Boolean))].slice(0, 100);

export async function POST(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: '로컬 실행 전용 기능입니다.' }, { status: 400 });
  const b = await req.json();
  const out = await updateDb((db) => {
    if (b.own || b.competitor) db.keywords = { own: cleanList(b.own), competitor: cleanList(b.competitor) };
    if (b.filter) {
      db.filter = { enabled: !!b.filter.enabled, strict: !!b.filter.strict, include: cleanList(b.filter.include), exclude: cleanList(b.filter.exclude) };
      // 이미 저장된 노출에도 바로 적용 (객실 상품 등 제거)
      const before = db.exposures.length;
      db.exposures = db.exposures.filter((e) => passesFilter(e.name, db.filter));
      return { keywords: db.keywords, filter: db.filter, removed: before - db.exposures.length };
    }
    return { keywords: db.keywords, filter: db.filter, removed: 0 };
  });
  return NextResponse.json(out);
}
