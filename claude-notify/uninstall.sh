#!/bin/bash
# Claude Code 알림 커스텀 제거 — install.sh 가 넣은 훅·링크·설정만 지운다.
#   ./uninstall.sh [설정 폴더 ...]   (기본: $CLAUDE_CONFIG_DIR, 없으면 ~/.claude)
set -euo pipefail
dirs=("$@")
[ ${#dirs[@]} -eq 0 ] && dirs=("${CLAUDE_CONFIG_DIR:-$HOME/.claude}")
for cfg in "${dirs[@]}"; do
  cfg="${cfg/#\~/$HOME}"
  rm -f "$cfg/hooks/claude-notify.sh"
  S="$cfg/settings.json"
  [ -f "$S" ] || continue
  cp "$S" "$S.bak-claude-notify"
  jq '
    def strip: map(select(all(.hooks[]?; (.command // "") | test("claude-notify\\.sh") | not)));
    del(.preferredNotifChannel)
    | if .hooks.Stop then .hooks.Stop |= strip else . end
    | if .hooks.Notification then .hooks.Notification |= strip else . end
    | if (.hooks.Stop // [1]) == [] then del(.hooks.Stop) else . end
    | if (.hooks.Notification // [1]) == [] then del(.hooks.Notification) else . end
  ' "$S.bak-claude-notify" > "$S"
  echo "제거: $cfg  (백업: $S.bak-claude-notify)"
done
