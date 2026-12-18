#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js가 설치되어 있지 않습니다. 열리는 페이지에서 LTS 버전을 설치한 뒤 다시 실행하세요."
  open https://nodejs.org/ko; read -p "엔터를 누르면 닫힙니다"; exit 1
fi
# 실제 동작은 scripts/launcher.mjs 가 담당합니다 (자동 업데이트 포함)
node scripts/launcher.mjs
read -p "엔터를 누르면 닫힙니다"
