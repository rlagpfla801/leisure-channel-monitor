/**
 * [가격 수집] → 등록 링크를 차례로 열어 화면에 노출된 판매가 확인
 * 직접 누를 때만 실행(예약 없음), 링크 사이 3초 대기, 접근 제한 시 우회하지 않고 중단 사유 기록.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { SHOT_DIR, isLocalRuntime, readDb } from '@/lib/exposure/store';
import { readPw, updatePw } from '@/lib/pricewatch/store';
import type { PriceResult, PriceRun } from '@/lib/pricewatch/types';
import { pushToWeb } from '@/lib/sync-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const g = globalThis as unknown as { __priceCollecting?: boolean };

export async function POST(req: Request) {
  if (!isLocalRuntime()) return NextResponse.json({ error: '가격 수집은 PC에서 실행한 홈페이지에서만 동작합니다. (홈페이지_실행 파일로 실행)' }, { status: 400 });
  if (g.__priceCollecting) return NextResponse.json({ error: '이미 가격 수집이 진행 중입니다.' }, { status: 409 });
  g.__priceCollecting = true;
  try {
    const body = await req.json().catch(() => ({}));
    const pw = await readPw();
    const links = pw.links.filter((l) => l.enabled && (!body.linkIds || body.linkIds.includes(l.id)));
    if (!links.length) return NextResponse.json({ error: '수집할 링크가 없습니다. 먼저 사이트별 링크를 등록하세요.' }, { status: 400 });
    await fs.mkdir(SHOT_DIR, { recursive: true });
    const exDb = await readDb();
    // @ts-ignore – 순수 JS 수집 모듈
    const { passesFilter } = await import(/* webpackIgnore: true */ pathToFileURL(path.join(process.cwd(), 'collector', 'classify.mjs')).href);
    const { launchBrowser } = await import(/* webpackIgnore: true */ pathToFileURL(path.join(process.cwd(), 'collector', 'collect.mjs')).href);
    const { collectPrice } = await import(/* webpackIgnore: true */ pathToFileURL(path.join(process.cwd(), 'collector', 'price.mjs')).href);
    const browser = await launchBrowser({ headless: process.env.COLLECT_HEADLESS === '1' });
    const run: PriceRun = { id: `p-${Date.now().toString(36)}`, startedAt: new Date().toISOString(), finishedAt: '', results: [] };
    try {
      for (const l of links) {
        const r = await collectPrice(browser, l, { outDir: SHOT_DIR, passesFilter: (n: string) => passesFilter(n, exDb.filter).pass });
        const res: PriceResult = {
          linkId: l.id, channel: l.channel, facility: l.facility, label: l.label, url: l.url,
          status: r.status, reason: r.reason ?? null, pageKind: r.pageKind ?? null, httpStatus: r.httpStatus ?? null, robots: r.robots ?? null,
          screenshot: r.screenshot ?? null, totalCards: r.totalCards ?? null, items: r.items ?? [], startedAt: r.startedAt, finishedAt: r.finishedAt,
        };
        run.results.push(res);
        if (l !== links[links.length - 1]) await new Promise((ok) => setTimeout(ok, 3000));
      }
    } finally {
      await browser.close();
    }
    run.finishedAt = new Date().toISOString();
    await updatePw((db) => { db.runs.unshift(run); });
    const web = await pushToWeb('가격 수집').catch(() => null);
    return NextResponse.json({ ok: true, run, web });
  } catch (e) {
    const msg = (e as Error).message;
    const hint = /Executable doesn't exist|playwright install/i.test(msg) ? ' → 수집용 브라우저가 설치되지 않았습니다. 홈페이지_실행 파일로 다시 실행하세요.' : '';
    return NextResponse.json({ error: `가격 수집 오류: ${msg.split('\n')[0]}${hint}` }, { status: 500 });
  } finally {
    g.__priceCollecting = false;
  }
}
