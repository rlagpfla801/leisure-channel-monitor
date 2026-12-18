@echo off
chcp 65001 >nul
cd /d "%~dp0"
title G마켓 수집 테스트
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js가 설치되어 있지 않습니다. 열리는 페이지에서 LTS 버전을 설치한 뒤 이 파일을 다시 실행하세요.
  start https://nodejs.org/ko
  pause
  exit /b
)
if not exist node_modules (
  echo [1/3] 처음 실행: 필요한 프로그램을 설치합니다. 몇 분 걸릴 수 있어요...
  call npm install
)
echo [2/3] 수집용 브라우저(Chromium)를 확인합니다...
call npx playwright install chromium
echo [3/3] G마켓 수집 테스트를 시작합니다.
call npm run test:gmarket
echo.
echo 이 창은 닫아도 됩니다.
pause
