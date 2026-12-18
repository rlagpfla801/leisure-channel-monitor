@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 노출 모니터링 홈페이지
set /p APPVER=<VERSION
echo 노출 모니터링 홈페이지 버전 %APPVER%
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js가 설치되어 있지 않습니다. 열리는 페이지에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  start https://nodejs.org/ko
  pause
  exit /b
)
rem 이미 켜져 있는 이전 홈페이지(3000번 포트)가 있으면 먼저 끕니다
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3000 " ^| findstr "LISTENING"') do (
  echo 이전에 켜 둔 홈페이지를 종료합니다 [PID %%p]
  taskkill /PID %%p /F >nul 2>nul
)
if not exist node_modules\playwright (
  echo [1/4] 필요한 프로그램을 설치합니다. 몇 분 걸릴 수 있어요...
  call npm install
)
echo [2/4] 수집용 브라우저(Chromium)를 확인합니다...
call npx playwright install chromium
set BUILTVER=
if exist .next\app-version.txt set /p BUILTVER=<.next\app-version.txt
if not "%BUILTVER%"=="%APPVER%" (
  echo [3/4] 새 버전으로 홈페이지를 준비합니다. 1~2분 걸려요...
  call npm run build
  copy /y VERSION .next\app-version.txt >nul
)
echo [4/4] 홈페이지를 엽니다: http://localhost:3000/exposure
echo 이 검은 창을 닫으면 홈페이지도 꺼집니다. 쓰는 동안 열어 두세요.
start "" http://localhost:3000/exposure
call npx next start -p 3000
pause
