/**
 * [데이터 수집] 버튼 → Playwright로 등록 URL을 차례로 열어 노출 상품 수집
 * 사용자가 직접 누를 때만 실행되며(예약 실행 없음), 페이지 사이 3초 대기합니다.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { SHOT_DIR, isLocalRuntime, readDb, updateDb, applyRun } from '@/lib/exposure/store';
import type { CollectRun, PageRun, SeenItem } from '@/lib/exposure/types';
import { pushToWeb } from '@/lib/sync-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const g = globalThis as unknown as { __collecting?: boolean };

export async function POST(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: '브라우저 수집은 PC에서 실행한 홈페이지에서만 동작합니다. (홈페이지_실행 파일로 실행)' }, { status: 400 });
  if (g.__collecting) return NextResponse.json({ error: '이미 수집이 진행 중입니다.' }, { status: 409 });
  g.__collecting = true;
  try {
    const body = await req.json().catch(() => ({}));
    const db = await readDb();
    const targets = db.targets.filter((t) => t.enabled && (!body.targetIds || body.targetIds.includes(t.id)));
    if (!targets.length) return NextResponse.json({ error: '수집할 URL이 없습니다. 모니터링 설정에서 URL을 등록하세요.' }, { status: 400 });
    await fs.mkdir(SHOT_DIR, { recursive: true });
    // @ts-ignore – 순수 JS 수집 모듈
    const { passesFilter } = await import(/* webpackIgnore: true */ pathToFileURL(path.join(process.cwd(), 'collector', 'classify.mjs')).href);
    const { collectPage, launchBrowser } = await import(/* webpackIgnore: true */ pathToFileURL(path.join(process.cwd(), 'collector', 'collect.mjs')).href);
    const browser = await launchBrowser({ headless: process.env.COLLECT_HEADLESS === '1' });
    const run: CollectRun = { id: `r-${Date.now().toString(36)}`, startedAt: new Date().toISOString(), finishedAt: '', trigger: 'manual', pages: [] };
    try {
      for (const t of targets) {
        const r = await collectPage(browser, { url: t.url, label: t.label }, { keywords: db.keywords, outDir: SHOT_DIR });
        const matched = (r.items as any[]).filter((i) => i.side);
        const kept = matched.filter((i) => passesFilter(i.name, db.filter).pass);
        const items: SeenItem[] = kept.map((i) => ({
          section: i.section, positionInSection: i.positionInSection, positionOnPage: i.positionOnPage, name: i.name, brand: i.brand,
          price: i.price, originalPrice: i.originalPrice, discountRate: i.discountRate, url: i.url, isAd: i.isAd, side: i.side, keyword: i.keyword, basis: i.basis,
        }));
        const page: PageRun = {
          targetId: t.id, label: t.label, channel: t.channel, url: t.url, pageType: t.pageType,
          status: r.status, reason: r.reason ?? null, httpStatus: r.httpStatus ?? null, robots: r.robots ?? null, mode: r.mode,
          screenshot: r.screenshot ?? null, totalProducts: r.items.length, filteredOut: matched.length - kept.length, sections: [...new Set((r.items as any[]).map((i) => i.section))] as string[],
          items, startedAt: r.startedAt, finishedAt: r.finishedAt,
        };
        run.pages.push(page);
        if (t !== targets[targets.length - 1]) await new Promise((res) => setTimeout(res, 3000));
      }
    } finally {
      await browser.close();
    }
    run.finishedAt = new Date().toISOString();
    await updateDb((d) => applyRun(d, run));
    const web = await pushToWeb('노출 수집').catch(() => null);
    return NextResponse.json({ ok: true, run, web });
  } catch (e) {
    const msg = (e as Error).message;
    const hint = /Executable doesn't exist|playwright install/i.test(msg) ? ' → 수집용 브라우저가 설치되지 않았습니다. 홈페이지_실행 파일로 다시 실행하세요.' : /Cannot find (module|package) 'playwright'/i.test(msg) ? ' → npm install 이 필요합니다. 홈페이지_실행 파일로 다시 실행하세요.' : '';
    return NextResponse.json({ error: `수집 실행 오류: ${msg.split('\n')[0]}${hint}` }, { status: 500 });
  } finally {
    g.__collecting = false;
  }
}
