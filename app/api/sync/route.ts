/** 웹 버전: PC에서 보낸 데이터 받기 / 마지막 반영 시각 */
import { gunzipSync } from 'node:zlib';
import { NextResponse } from 'next/server';
import { blobConfigured, getSnapshot, putSnapshot, type Snapshot } from '@/lib/snapshot';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const s = await getSnapshot();
  return NextResponse.json({ web: !!process.env.VERCEL, storage: blobConfigured(), syncedAt: s?.syncedAt ?? null, teamPassword: !!process.env.TEAM_PASSWORD });
}

export async function POST(req: Request) {
  if (!process.env.VERCEL) return NextResponse.json({ error: '이 주소는 웹 버전 주소가 아닙니다.' }, { status: 400 });
  if (!process.env.SYNC_TOKEN) return NextResponse.json({ error: '웹 버전에 SYNC_TOKEN 환경변수가 없습니다. Vercel 설정에서 추가해 주세요.' }, { status: 503 });
  if (req.headers.get('x-sync-token') !== process.env.SYNC_TOKEN) return NextResponse.json({ error: '공유 비밀번호(SYNC_TOKEN)가 웹 버전과 다릅니다.' }, { status: 401 });
  if (!blobConfigured()) return NextResponse.json({ error: '웹 버전에 저장소(Vercel Blob)가 연결되지 않았습니다. Vercel > Storage에서 Blob을 만들고 이 프로젝트에 연결해 주세요.' }, { status: 503 });
  const gz = Buffer.from(await req.arrayBuffer());
  let snap: Snapshot;
  try { snap = JSON.parse(gunzipSync(gz).toString('utf8')); if (snap.version !== 1 || !snap.exposure) throw new Error(); }
  catch { return NextResponse.json({ error: '받은 데이터 형식이 올바르지 않습니다.' }, { status: 400 }); }
  try { await putSnapshot(gz); }
  catch (e) { return NextResponse.json({ error: `웹 저장소 저장 실패: ${(e as Error).message}` }, { status: 500 }); }
  return NextResponse.json({ ok: true, syncedAt: snap.syncedAt });
}
