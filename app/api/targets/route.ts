import { NextResponse } from 'next/server';
import { addTarget, deleteTarget, getTargets } from '@/lib/store';

export const dynamic = 'force-dynamic';
export async function GET() { return NextResponse.json(await getTargets()); }
export async function POST(req: Request) {
  const b = await req.json();
  if (!b.facility || !b.productName || !b.supplyChannel || !b.supplyPrice || !b.keyword) {
    return NextResponse.json({ error: '필수 항목이 비어 있습니다.' }, { status: 400 });
  }
  const t = await addTarget({ facility: b.facility, productName: b.productName, supplyChannel: b.supplyChannel, supplyPrice: Number(b.supplyPrice), keyword: b.keyword, startedAt: b.startedAt || new Date().toISOString().slice(0, 10), active: true });
  return NextResponse.json(t);
}
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get('id');
  if (id) await deleteTarget(id);
  return NextResponse.json({ ok: true });
}
