import { NextResponse } from 'next/server';
import { getSettings, saveSettings } from '@/lib/store';

export const dynamic = 'force-dynamic';
export async function GET() { return NextResponse.json(await getSettings()); }
export async function POST(req: Request) {
  const s = await req.json();
  await saveSettings(s);
  return NextResponse.json({ ok: true });
}
