import { NextResponse } from 'next/server';
import { isLocalRuntime } from '@/lib/exposure/store';
import { channelOfUrl, readPw, updatePw } from '@/lib/pricewatch/store';
import type { PriceLink } from '@/lib/pricewatch/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  if (!isLocalRuntime()) return NextResponse.json({ local: false, links: [], runs: [] });
  const db = await readPw();
  return NextResponse.json({ local: true, links: db.links, runs: db.runs.slice(0, 10) });
}

/** 링크 등록·수정 */
export async function POST(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: 'PC에서 실행한 홈페이지에서만 링크를 등록할 수 있습니다.' }, { status: 400 });
  const b = await req.json();
  let url: URL;
  try { url = new URL(String(b.url).trim()); if (!/^https?:$/.test(url.protocol)) throw new Error(); } catch { return NextResponse.json({ error: '올바른 링크(https://…)를 입력하세요.' }, { status: 400 }); }
  const facility = String(b.facility ?? '').trim();
  if (!facility) return NextResponse.json({ error: '어떤 시설의 가격인지 시설명을 입력하세요.' }, { status: 400 });
  const links = await updatePw((db) => {
    const ex = b.id ? db.links.find((l) => l.id === b.id) : undefined;
    const next: PriceLink = {
      id: ex?.id ?? `pl-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      channel: String(b.channel ?? '').trim() || channelOfUrl(url.href),
      facility, label: String(b.label ?? '').trim(), url: url.href,
      enabled: b.enabled ?? true, createdAt: ex?.createdAt ?? new Date().toISOString(),
    };
    if (ex) Object.assign(ex, next); else db.links.push(next);
    return db.links;
  });
  return NextResponse.json({ ok: true, links });
}

export async function DELETE(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: 'PC 버전에서만 가능합니다.' }, { status: 400 });
  const id = new URL(req.url).searchParams.get('id');
  const links = await updatePw((db) => { db.links = db.links.filter((l) => l.id !== id); return db.links; });
  return NextResponse.json({ ok: true, links });
}
