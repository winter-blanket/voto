#!/bin/bash
# 순수 로직 하네스 실행. 테스트 타깃이 없어 standalone swiftc 로 돌린다.
#   ./harness/run.sh            # 전체
#   ./harness/run.sh <이름>     # 하나만
set -euo pipefail
cd "$(dirname "$0")/.."

status=0
for dir in harness/*/; do
  name=$(basename "$dir")
  [ $# -eq 0 ] || [ "$name" = "${1:-}" ] || continue
  out=$(mktemp -d)
  swiftc -enable-bare-slash-regex \
    Voto/Models/*.swift Voto/Services/*.swift "$dir/main.swift" \
    -o "$out/run" 2>"$out/err" || { echo "✗ $name 컴파일 실패"; cat "$out/err"; status=1; continue; }
  echo -n "$name: "
  "$out/run" || status=1
done
exit $status
