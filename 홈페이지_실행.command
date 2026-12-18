#!/bin/bash
cd "$(dirname "$0")"
APPVER=$(cat VERSION); echo "노출 모니터링 홈페이지 버전 $APPVER"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js가 설치되어 있지 않습니다. 열리는 페이지에서 LTS 버전을 설치한 뒤 다시 실행하세요."
  open https://nodejs.org/ko; read -p "엔터를 누르면 닫힙니다"; exit 1
fi
# 이미 켜져 있는 이전 홈페이지(3000번 포트) 종료
PIDS=$(lsof -ti tcp:3000 -sTCP:LISTEN 2>/dev/null); [ -n "$PIDS" ] && { echo "이전 홈페이지 종료: $PIDS"; kill $PIDS; sleep 1; }
[ -d node_modules/playwright ] || { echo "[1/4] 필요한 프로그램 설치 중..."; npm install; }
echo "[2/4] 수집용 브라우저 확인..."; npx playwright install chromium
if [ "$(cat .next/app-version.txt 2>/dev/null)" != "$APPVER" ]; then echo "[3/4] 새 버전 준비 중..."; npm run build && cp VERSION .next/app-version.txt; fi
echo "[4/4] http://localhost:3000/exposure 를 엽니다. 이 창을 닫으면 홈페이지도 꺼집니다."
(sleep 4; open http://localhost:3000/exposure) &
npx next start -p 3000
