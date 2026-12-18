#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js가 설치되어 있지 않습니다. 열리는 페이지에서 LTS 버전을 설치한 뒤 다시 실행하세요."
  open https://nodejs.org/ko; read -p "엔터를 누르면 닫힙니다"; exit 1
fi
[ -d node_modules ] || { echo "[1/3] 처음 실행: 필요한 프로그램 설치 중..."; npm install; }
echo "[2/3] 수집용 브라우저(Chromium) 확인..."; npx playwright install chromium
echo "[3/3] G마켓 수집 테스트 시작"; npm run test:gmarket
read -p "완료. 엔터를 누르면 닫힙니다"
