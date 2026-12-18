import { NextResponse } from 'next/server';
import { searchFacility } from '@/lib/search';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json();
  if (!body.facility) return NextResponse.json({ error: '시설명을 입력하세요.' }, { status: 400 });
  try {
    const result = await searchFacility({ facility: body.facility, keyword: body.keyword, referenceTitle: body.productName, channels: body.channels });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
