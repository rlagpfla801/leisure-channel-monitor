/** PC 버전: 웹 공유 설정 저장 / 지금 보내기 */
import { NextResponse } from 'next/server';
import { isLocalRuntime } from '@/lib/exposure/store';
import { pushToWeb, readSyncConfig, writeSyncConfig } from '@/lib/sync-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  if (!isLocalRuntime()) return NextResponse.json({ local: false });
  const c = await readSyncConfig();
  return NextResponse.json({ local: true, url: c.url, hasToken: !!c.token, includeSales: c.includeSales, last: c.last ?? null });
}

export async function POST(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: 'PC 버전에서만 설정할 수 있습니다.' }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const c = await readSyncConfig();
  if (b.url != null) c.url = String(b.url).trim();
  if (b.token) c.token = String(b.token).trim();
  if (b.includeSales != null) c.includeSales = !!b.includeSales;
  await writeSyncConfig(c);
  if (!b.push) return NextResponse.json({ ok: true });
  if (!c.token) return NextResponse.json({ error: '공유 비밀번호를 먼저 저장하세요.' }, { status: 400 });
  const last = await pushToWeb('직접 보내기');
  return NextResponse.json({ ok: !!last?.ok, last }, { status: last?.ok ? 200 : 502 });
}
