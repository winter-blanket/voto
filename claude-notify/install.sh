#!/bin/bash
# Claude Code 알림 커스텀 설치 — 여러 번 실행해도 결과가 같다.
#
#   ./install.sh                       # $CLAUDE_CONFIG_DIR, 없으면 ~/.claude 에 설치
#   ./install.sh ~/.claude ~/.claude-work   # 설정 폴더 여러 개에 설치
#
# 하는 일
#   1. terminal-notifier 설치(Homebrew)와 macOS 알림 권한 요청
#   2. <설정 폴더>/hooks/claude-notify.sh → 이 저장소의 notify.sh 심볼릭 링크 (git pull 하면 바로 반영)
#   3. <설정 폴더>/settings.json 에 Stop·Notification 훅 추가, 기본 알림 끄기(preferredNotifChannel)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
NOTIFY="$HERE/notify.sh"

command -v jq >/dev/null || { echo "jq 가 필요합니다: brew install jq" >&2; exit 1; }

if ! command -v terminal-notifier >/dev/null; then
  command -v brew >/dev/null || { echo "Homebrew 가 필요합니다 (terminal-notifier 설치용)" >&2; exit 1; }
  brew install terminal-notifier
fi

dirs=("$@")
[ ${#dirs[@]} -eq 0 ] && dirs=("${CLAUDE_CONFIG_DIR:-$HOME/.claude}")

for cfg in "${dirs[@]}"; do
  cfg="${cfg/#\~/$HOME}"
  mkdir -p "$cfg/hooks"
  ln -sfn "$NOTIFY" "$cfg/hooks/claude-notify.sh"

  S="$cfg/settings.json"
  [ -f "$S" ] || echo '{}' > "$S"
  cp "$S" "$S.bak-claude-notify"
  CMD='"${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/hooks/claude-notify.sh'
  [ "$cfg" != "${CLAUDE_CONFIG_DIR:-$HOME/.claude}" ] && CMD="\"$cfg/hooks/claude-notify.sh\""
  jq --arg c "$CMD" '
    def strip: map(select(all(.hooks[]?; (.command // "") | test("claude-notify\\.sh|iterm-notify\\.sh") | not)));
    .preferredNotifChannel = "notifications_disabled"
    | .hooks.Stop = ((.hooks.Stop // []) | strip) + [{"hooks":[{"type":"command","command":$c,"timeout":5}]}]
    | .hooks.Notification = ((.hooks.Notification // []) | strip)
        + [{"matcher":"permission_prompt|elicitation_dialog","hooks":[{"type":"command","command":$c,"timeout":5}]}]
  ' "$S.bak-claude-notify" > "$S"
  echo "설치: $cfg  (백업: $S.bak-claude-notify)"
done

# 알림 권한 요청: 터미널에서 바로 실행하면 macOS 가 권한을 묻지 않고 막으므로 앱으로 한 번 연다.
TN_BIN=$(readlink -f "$(command -v terminal-notifier)" 2>/dev/null || true)
APP=$(grep -o '/[^"]*terminal-notifier\.app' "$TN_BIN" 2>/dev/null | head -1 || true)
[ -z "$APP" ] && APP=$(ls -d "$(brew --prefix terminal-notifier 2>/dev/null)"/terminal-notifier.app 2>/dev/null | head -1 || true)
if [ -n "$APP" ]; then
  /usr/bin/open -n "$APP" --args -title "Claude 알림" -message "알림 권한을 허용해 주세요" || true
  echo "권한 요청 창이 뜨면 '허용'을 누르세요. (시스템 설정 → 알림 → terminal-notifier 에서도 켤 수 있음)"
fi
echo "실행 중인 Claude Code 세션에는 /hooks 를 한 번 열거나 재시작하면 적용됩니다."
