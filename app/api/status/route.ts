import { NextResponse } from 'next/server';
import { collectorStatuses, anyCollectorReady } from '@/lib/collectors';
import { supabaseEnabled } from '@/lib/store';

export const dynamic = 'force-dynamic';
export async function GET() {
  return NextResponse.json({ db: supabaseEnabled() ? 'supabase' : 'memory', liveCollection: anyCollectorReady(), channels: collectorStatuses() });
}
