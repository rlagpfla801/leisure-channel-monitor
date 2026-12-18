import { NextResponse } from 'next/server';
import { buildInsights } from '@/lib/exposure/insights';
import { isLocalRuntime, readDb } from '@/lib/exposure/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const db = await readDb();
  return NextResponse.json({ ...db, insights: buildInsights(db), local: isLocalRuntime() });
}
