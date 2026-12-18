import { NextResponse } from 'next/server';
import { isLocalRuntime, updateDb } from '@/lib/exposure/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const cleanList = (a: unknown) => [...new Set((Array.isArray(a) ? a : []).map((s) => String(s).trim()).filter(Boolean))].slice(0, 100);

export async function POST(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: '로컬 실행 전용 기능입니다.' }, { status: 400 });
  const b = await req.json();
  const kw = await updateDb((db) => { db.keywords = { own: cleanList(b.own), competitor: cleanList(b.competitor) }; return db.keywords; });
  return NextResponse.json(kw);
}
