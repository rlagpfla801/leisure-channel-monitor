/**
 * PC 실행기 (홈페이지_실행.bat / .command 가 이 파일만 실행합니다)
 *  1) GitHub에서 새 버전 확인 → 있으면 받아서 덮어쓰기 (local-data는 절대 건드리지 않음)
 *  2) 이전에 켜 둔 홈페이지(3000번 포트) 종료
 *  3) 필요 시 npm install / Chromium 설치 / 빌드
 *  4) 홈페이지 실행 후 브라우저로 열기
 */
import { execSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const REPO = 'rlagpfla801/leisure-channel-monitor';
const PORT = 3000;
const URL_OPEN = `http://localhost:${PORT}/exposure`;
const KEEP = new Set(['local-data', 'node_modules', '.next', '.git', '.env', '.env.local']);
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';
const npx = isWin ? 'npx.cmd' : 'npx';
// .bin 바로가기(next.cmd 등)가 없어도 되도록 패키지 실행 파일을 node로 직접 실행
const NEXT_BIN = path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
const PW_BIN = path.join(ROOT, 'node_modules', 'playwright', 'cli.js');
const runNode = (args, timeout) => { const r = spawnSync(process.execPath, args, { stdio: 'inherit', timeout }); return r.status === 0; };
const say = (s) => console.log(s);
const readVer = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
const run = (cmd, args, timeout) => { const r = spawnSync(cmd, args, { stdio: 'inherit', shell: isWin, timeout }); return r.status === 0; };

function token() {
  const t = readVer(path.join(ROOT, 'local-data', 'github-token.txt'));
  return t || process.env.GITHUB_TOKEN || '';
}

async function remoteVersion() {
  const t = token();
  const url = t ? `https://api.github.com/repos/${REPO}/contents/VERSION?ref=main` : `https://raw.githubusercontent.com/${REPO}/main/VERSION`;
  const headers = t ? { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github.raw' } : {};
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(res.status === 404 || res.status === 401 ? '저장소가 비공개라 확인할 수 없음 – 공개로 바꾸거나 local-data\github-token.txt 에 토큰 필요' : `HTTP ${res.status}`);
  return (await res.text()).trim();
}

function copyOver(src, dst) {
  for (const name of fs.readdirSync(src)) {
    if (KEEP.has(name)) continue;
    const s = path.join(src, name), d = path.join(dst, name);
    if (fs.statSync(s).isDirectory()) { fs.mkdirSync(d, { recursive: true }); copyOver(s, d); }
    else fs.copyFileSync(s, d);
  }
}

async function selfUpdate() {
  const local = readVer(path.join(ROOT, 'VERSION'));
  let remote;
  try { remote = await remoteVersion(); } catch (e) { say(`· 업데이트 확인 건너뜀 (${e.message}) → 현재 버전 ${local}로 실행`); return false; }
  if (!remote || remote === local) { say(`· 최신 버전입니다 (${local})`); return false; }
  say(`· 새 버전 ${remote} 발견 (현재 ${local}) → 내려받는 중...`);
  const t = token();
  const zipUrl = t ? `https://api.github.com/repos/${REPO}/zipball/main` : `https://codeload.github.com/${REPO}/zip/refs/heads/main`;
  const res = await fetch(zipUrl, { headers: t ? { Authorization: `Bearer ${t}` } : {}, redirect: 'follow' });
  if (!res.ok) { say(`· 내려받기 실패 (HTTP ${res.status}) → 현재 버전으로 실행`); return false; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lcm-update-'));
  const zip = path.join(tmp, 'update.zip');
  fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  // Windows 10 이상과 macOS에 기본 포함된 tar 로 압축 해제 (별도 설치 불필요)
  const ok = run('tar', ['-xf', zip, '-C', tmp]);
  const top = fs.readdirSync(tmp).map((n) => path.join(tmp, n)).find((p) => fs.statSync(p).isDirectory());
  if (!ok || !top || !fs.existsSync(path.join(top, 'package.json'))) { say('· 압축 해제 실패 → 현재 버전으로 실행'); return false; }
  const pkgBefore = readVer(path.join(ROOT, 'package.json'));
  copyOver(top, ROOT);
  fs.rmSync(tmp, { recursive: true, force: true });
  if (readVer(path.join(ROOT, 'package.json')) !== pkgBefore) fs.writeFileSync(path.join(ROOT, 'local-data', '.needs-install'), '1');
  say(`· ${remote} 로 업데이트 완료 (수집 기록 local-data 는 그대로)`);
  return true;
}

function stopOldServer() {
  try {
    if (isWin) {
      const out = execSync(`netstat -ano -p tcp`, { encoding: 'utf8' });
      const pids = [...new Set(out.split('\n').filter((l) => l.includes(`:${PORT} `) && /LISTENING/i.test(l)).map((l) => l.trim().split(/\s+/).pop()).filter((p) => p && p !== '0'))];
      for (const p of pids) { say(`· 이전에 켜 둔 홈페이지 종료 (PID ${p})`); spawnSync('taskkill', ['/PID', p, '/F'], { stdio: 'ignore' }); }
    } else {
      const pids = execSync(`lsof -ti tcp:${PORT} -sTCP:LISTEN || true`, { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
      for (const p of pids) { say(`· 이전에 켜 둔 홈페이지 종료 (PID ${p})`); try { process.kill(Number(p)); } catch { /* noop */ } }
    }
  } catch { /* 확인 실패 시 무시 */ }
}

function openBrowser() {
  const cmd = isWin ? ['cmd', ['/c', 'start', '', URL_OPEN]] : process.platform === 'darwin' ? ['open', [URL_OPEN]] : ['xdg-open', [URL_OPEN]];
  spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).unref();
}

async function main() {
  fs.mkdirSync(path.join(ROOT, 'local-data'), { recursive: true });
  say(`\n=== 노출 모니터링 홈페이지 (버전 ${readVer('VERSION')}) ===\n`);
  if (!process.argv.includes('--no-update') && (await selfUpdate())) {
    // 새 코드로 실행기를 다시 시작
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--no-update'], { stdio: 'inherit' });
    process.exit(r.status ?? 0);
  }
  stopOldServer();
  const needsInstall = !fs.existsSync(PW_BIN) || !fs.existsSync(NEXT_BIN) || fs.existsSync(path.join(ROOT, 'local-data', '.needs-install'));
  if (needsInstall) {
    say('[1/3] 필요한 프로그램 설치 중 (처음 또는 업데이트 후 1회, 3~10분 걸려요)...');
    say('      · 내려받는 파일 이름이 계속 올라가면 정상입니다. 화면이 멈춰 보이면 이 창을 클릭한 뒤 Enter 키를 한 번 눌러 주세요.');
    say('      · 회사망에서 10분 넘게 진행이 없으면 다른 인터넷(휴대폰 핫스팟 등)으로 다시 실행해 주세요.');
    const args = ['install', '--no-audit', '--no-fund', '--loglevel=http', '--fetch-timeout=60000', '--fetch-retries=5'];
    if (!run(npm, args, 20 * 60 * 1000)) {
      if (!fs.existsSync(NEXT_BIN) || !fs.existsSync(PW_BIN)) { say('npm install 실패. 인터넷 연결(회사망 차단 여부)을 확인하고 다시 실행해 주세요. 이 창을 캡처해 보내 주셔도 됩니다.'); process.exit(1); }
      say('· 설치에 실패했지만 기존 프로그램이 있어 그대로 실행합니다.');
    }
    fs.rmSync(path.join(ROOT, 'local-data', '.needs-install'), { force: true });
  }
  say('[2/3] 수집용 브라우저(Chromium) 확인...');
  if (!runNode([PW_BIN, 'install', 'chromium'], 120000)) say('· 수집용 Chromium을 받지 못했습니다 (회사망 등). PC에 설치된 Edge 브라우저로 수집합니다.');
  const ver = readVer('VERSION');
  if (readVer(path.join('.next', 'app-version.txt')) !== ver) {
    say('[3/3] 새 버전 화면 준비 중 (1~2분)...');
    if (!runNode([NEXT_BIN, 'build'])) { say('빌드 실패. 이 창의 오류 내용을 캡처해 보내 주세요.'); process.exit(1); }
    fs.writeFileSync(path.join('.next', 'app-version.txt'), ver);
  }
  say(`\n홈페이지: ${URL_OPEN}\n이 창을 닫으면 홈페이지도 꺼집니다. 쓰는 동안 열어 두세요.\n`);
  setTimeout(openBrowser, 3500);
  const srv = spawn(process.execPath, [NEXT_BIN, 'start', '-p', String(PORT)], { stdio: 'inherit' });
  srv.on('exit', (c) => process.exit(c ?? 0));
}

main().catch((e) => { console.error('실행 오류:', e); process.exit(1); });
