import { NextResponse } from 'next/server';
import { isLocal, localKeyStatus, saveLocalKeys } from '@/lib/local';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** PC 실행 전용: 화면에서 입력한 API 키를 이 PC의 local-data/api-keys.json 에 저장 (값은 다시 내려보내지 않음) */
export async function POST(req: Request) {
  if (!isLocal()) return NextResponse.json({ error: '웹 배포판에서는 Vercel 환경변수로 설정하세요.' }, { status: 400 });
  const body = await req.json();
  saveLocalKeys(body ?? {});
  return NextResponse.json({ keys: localKeyStatus() });
}
