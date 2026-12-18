import fs from 'node:fs/promises';
import path from 'node:path';
import { SHOT_DIR } from '@/lib/exposure/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[\w.-]+\.jpg$/.test(name)) return new Response('not found', { status: 404 });
  try {
    const buf = await fs.readFile(path.join(SHOT_DIR, name));
    return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
  } catch {
    return new Response('not found', { status: 404 });
  }
}
