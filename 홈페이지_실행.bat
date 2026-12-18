@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 노출 모니터링 홈페이지
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js가 설치되어 있지 않습니다. 열리는 페이지에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  start https://nodejs.org/ko
  pause
  exit /b
)
rem 실제 동작은 scripts\launcher.mjs 가 담당합니다 (자동 업데이트 포함). 이 파일은 바뀌지 않습니다.
node scripts\launcher.mjs
pause
