#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js가 설치되어 있지 않습니다. 열리는 페이지에서 LTS 버전을 설치한 뒤 다시 실행하세요."
  open https://nodejs.org/ko; read -p "엔터를 누르면 닫힙니다"; exit 1
fi
[ -d node_modules/playwright ] || { echo "[1/4] 처음 실행: 필요한 프로그램 설치 중..."; npm install; }
echo "[2/4] 수집용 브라우저 확인..."; npx playwright install chromium
[ -f .next/BUILD_ID ] || { echo "[3/4] 홈페이지 준비 중 (처음 한 번만)..."; npm run build; }
echo "[4/4] http://localhost:3000/exposure 를 엽니다. 이 창을 닫으면 홈페이지도 꺼집니다."
(sleep 4; open http://localhost:3000/exposure) &
npx next start -p 3000
