#!/bin/bash
# Voto 빌드 → /Applications 설치 → 재실행 한 방에.
#
# 사용법:
#   ./build-and-install.sh          # 빌드·설치 후 앱 실행
#   ./build-and-install.sh --no-run # 빌드·설치만 (실행 안 함)
#
# 유니버설(arm64 + x86_64) Release로 빌드해 build/UniversalRelease/ 에 두고,
# 실행 중인 Voto를 종료한 뒤 /Applications/Voto.app 을 교체한다.

set -euo pipefail

# 스크립트 위치를 기준으로 프로젝트 루트를 잡는다 (어디서 실행해도 동작)
cd "$(dirname "$0")"

APP_NAME="Voto"
BUILD_DIR="$PWD/build/UniversalRelease"
BUILT_APP="$BUILD_DIR/$APP_NAME.app"
INSTALLED_APP="/Applications/$APP_NAME.app"
RUN_AFTER=true

for arg in "$@"; do
  case "$arg" in
    --no-run) RUN_AFTER=false ;;
    *) echo "알 수 없는 옵션: $arg" >&2; exit 1 ;;
  esac
done

echo "▶ 1/4  유니버설 Release 빌드…"
xcodebuild \
  -project "$APP_NAME.xcodeproj" \
  -scheme "$APP_NAME" \
  -configuration Release \
  -destination 'generic/platform=macOS' \
  ARCHS="arm64 x86_64" ONLY_ACTIVE_ARCH=NO \
  CONFIGURATION_BUILD_DIR="$BUILD_DIR" \
  CODE_SIGN_IDENTITY="-" CODE_SIGNING_REQUIRED=NO CODE_SIGNING_ALLOWED=YES \
  build \
  >/tmp/voto-build.log 2>&1 \
  || { echo "✗ 빌드 실패. 로그: /tmp/voto-build.log"; tail -20 /tmp/voto-build.log; exit 1; }

[ -d "$BUILT_APP" ] || { echo "✗ 빌드 산출물이 없음: $BUILT_APP"; exit 1; }
echo "  ✓ 빌드 완료 ($(lipo -archs "$BUILT_APP/Contents/MacOS/$APP_NAME"))"

echo "▶ 2/4  실행 중인 $APP_NAME 종료…"
osascript -e "quit app \"$APP_NAME\"" 2>/dev/null || true
sleep 1
pkill -x "$APP_NAME" 2>/dev/null || true
sleep 1

echo "▶ 3/4  /Applications 에 설치…"
rm -rf "$INSTALLED_APP"
cp -R "$BUILT_APP" "$INSTALLED_APP"
echo "  ✓ 설치 완료: $INSTALLED_APP"

if $RUN_AFTER; then
  echo "▶ 4/4  $APP_NAME 실행…"
  open -a "$INSTALLED_APP"
  echo "  ✓ 실행됨"
else
  echo "▶ 4/4  --no-run: 실행 생략"
fi

echo "완료 🎉"
