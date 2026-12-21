import { NextResponse } from 'next/server';
import { buildInsights } from '@/lib/exposure/insights';
import { isLocalRuntime, readDb } from '@/lib/exposure/store';
import { getSnapshot } from '@/lib/snapshot';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const db = await readDb();
  const local = isLocalRuntime();
  const snap = local ? null : await getSnapshot();
  return NextResponse.json({ ...db, insights: buildInsights(db), local, shared: !!snap, syncedAt: snap?.syncedAt ?? null });
}
