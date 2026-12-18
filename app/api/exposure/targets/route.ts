import { NextResponse } from 'next/server';
import { isLocalRuntime, updateDb } from '@/lib/exposure/store';
import type { PageType, WatchTarget } from '@/lib/exposure/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const channelOf = (url: string) => {
  const h = new URL(url).hostname;
  if (/gmarket\.co\.kr$/.test(h)) return 'G마켓';
  if (/auction\.co\.kr$/.test(h)) return '옥션';
  if (/11st\.co\.kr$/.test(h)) return '11번가';
  if (/coupang\.com$/.test(h)) return '쿠팡';
  if (/ssg\.com$/.test(h)) return 'SSG';
  if (/lotteon\.com$/.test(h)) return '롯데ON';
  if (/naver\.com$/.test(h)) return '네이버쇼핑';
  if (/(interpark|nol)\./.test(h)) return '인터파크(NOL)';
  if (/yanolja\.com$/.test(h)) return '야놀자';
  if (/kakao\.com$/.test(h)) return '카카오톡 쇼핑';
  if (/(yeogi\.com|goodchoice\.kr)$/.test(h)) return '여기어때';
  if (/klook\.com$/.test(h)) return '클룩';
  if (/kkday\.com$/.test(h)) return 'KKday';
  return h.replace(/^www\./, '');
};

/** 등록·수정 */
export async function POST(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: '로컬 실행 전용 기능입니다.' }, { status: 400 });
  const b = await req.json();
  let url: URL;
  try { url = new URL(b.url); } catch { return NextResponse.json({ error: '올바른 URL을 입력하세요.' }, { status: 400 }); }
  if (!/^https?:$/.test(url.protocol)) return NextResponse.json({ error: 'http(s) 주소만 등록할 수 있습니다.' }, { status: 400 });
  const t = await updateDb((db) => {
    const existing = b.id ? db.targets.find((x) => x.id === b.id) : null;
    const next: WatchTarget = {
      id: existing?.id ?? `t-${Date.now().toString(36)}`,
      channel: (b.channel || '').trim() || channelOf(url.href),
      label: (b.label || '').trim() || url.hostname,
      url: url.href,
      pageType: (b.pageType as PageType) || '기타',
      enabled: b.enabled ?? true,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    if (existing) Object.assign(existing, next); else db.targets.push(next);
    return next;
  });
  return NextResponse.json(t);
}

export async function DELETE(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: '로컬 실행 전용 기능입니다.' }, { status: 400 });
  const id = new URL(req.url).searchParams.get('id');
  await updateDb((db) => { db.targets = db.targets.filter((t) => t.id !== id); });
  return NextResponse.json({ ok: true });
}
