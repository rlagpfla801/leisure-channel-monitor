/**
 * G마켓 실제 수집 테스트 (1단계)
 * 실행: npm run test:gmarket   (또는 '수집테스트_실행' 파일 더블클릭)
 * 결과: local-data/test-runs/<시각>/report.html  (자동으로 열림)
 */
import { exec } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { collectPage, launchBrowser, writeJson } from './collect.mjs';
import { DEFAULT_FILTER } from './classify.mjs';
import { renderReport } from './report.mjs';

const TARGETS = [
  { label: 'G마켓 메인', url: 'https://www.gmarket.co.kr/' },
  { label: 'G마켓 여행', url: 'https://gtour.gmarket.co.kr/' },
];

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.resolve('local-data', 'test-runs', stamp);
await fs.mkdir(outDir, { recursive: true });
const headless = process.argv.includes('--headless');
console.log(`\n▶ 브라우저를 열어 G마켓 페이지 ${TARGETS.length}개를 확인합니다. (창이 뜨면 닫지 말고 기다려 주세요)\n`);
const browser = await launchBrowser({ headless });
const run = { startedAt: new Date().toISOString(), pages: [] };
try {
  for (const t of TARGETS) {
    process.stdout.write(`  - ${t.label} ... `);
    const r = await collectPage(browser, t, { outDir, filter: DEFAULT_FILTER });
    run.pages.push(r);
    console.log(`${r.status} / 상품 ${r.items.length}개 / 자사 ${r.items.filter((i) => i.side === 'own').length} / 경쟁사 ${r.items.filter((i) => i.side === 'competitor').length}${r.reason ? ` / ${r.reason}` : ''}`);
    await new Promise((res) => setTimeout(res, 3000)); // 사이트 부담을 줄이기 위해 페이지 사이 3초 대기
  }
} finally {
  await browser.close();
}
run.finishedAt = new Date().toISOString();
await writeJson(path.join(outDir, 'result.json'), run);
const report = path.join(outDir, 'report.html');
await fs.writeFile(report, renderReport(run), 'utf8');
console.log(`\n✔ 완료. 리포트: ${report}\n  (result.json 과 화면 캡처도 같은 폴더에 있습니다)\n`);
const opener = process.platform === 'win32' ? `start "" "${report}"` : process.platform === 'darwin' ? `open "${report}"` : `xdg-open "${report}"`;
if (!process.argv.includes('--no-open')) exec(opener);
