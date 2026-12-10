#!/bin/bash
# Claude Code 알림 훅 — Stop / Notification 훅에서 호출되며 stdin 으로 훅 JSON 을 받는다.
#
# 제목 = 상태(✅ 응답 완료 / 🔐 승인 필요 / ⭐ 입력 필요), 본문 = 세션 이름.
# 1순위 terminal-notifier (클릭하면 iTerm 활성화), 실패하면 iTerm OSC 9 로 대체.
# 디버그 기록: 환경변수 CLAUDE_NOTIFY_LOG=1 이면 $CLAUDE_CONFIG_DIR/hooks/claude-notify.log 에 남긴다.

input=$(cat)
cfg="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
LOG=/dev/null
[ "${CLAUDE_NOTIFY_LOG:-0}" = "1" ] && LOG="$cfg/hooks/claude-notify.log"
echo "$(date '+%F %T') fired: $(jq -c '{hook_event_name,notification_type,session_id}' <<<"$input")" >> "$LOG"

event=$(jq -r '.hook_event_name // empty' <<<"$input")
sid=$(jq -r '.session_id // empty' <<<"$input")
ntype=$(jq -r '.notification_type // empty' <<<"$input")

case "$event:$ntype" in
  Stop:*)                          title="✅ 응답 완료" ;;
  Notification:permission_prompt)  title="🔐 승인 필요" ;;
  Notification:elicitation_dialog) title="⭐ 입력 필요" ;;
  *) exit 0 ;;
esac

# 세션 이름 — 알림마다 새로 읽으므로 /rename 직후 바로 반영된다.
#  1) 세션 레지스트리(sessions/<pid>.json)의 이름이 사용자 지정(nameSource=user)이면 그것
#  2) 트랜스크립트의 마지막 custom-title(/rename 기록)
#  3) 레지스트리의 자동 이름 → 4) 작업 폴더 이름
name=""; reg_name=""; reg_src=""
if [ -n "$sid" ]; then
  f=$(grep -l "\"sessionId\":\"$sid\"" "$cfg"/sessions/*.json 2>/dev/null | head -1)
  if [ -n "$f" ]; then
    reg_name=$(jq -r '.name // empty' "$f")
    reg_src=$(jq -r '.nameSource // empty' "$f")
  fi
  [ "$reg_src" = "user" ] && name="$reg_name"
  if [ -z "$name" ]; then
    tp=$(jq -r '.transcript_path // empty' <<<"$input")
    [ -f "$tp" ] && name=$(grep -h '"type":"custom-title"' "$tp" | tail -1 | jq -r '.customTitle // empty' 2>/dev/null)
  fi
  [ -z "$name" ] && name="$reg_name"
fi
[ -z "$name" ] && name=$(basename "$(jq -r '.cwd // empty' <<<"$input")")

# 1순위: terminal-notifier (훅의 PATH 가 짧을 수 있어 Homebrew 경로도 본다)
TN=$(command -v terminal-notifier || ls /opt/homebrew/bin/terminal-notifier /usr/local/bin/terminal-notifier 2>/dev/null | head -1)
if [ -n "$TN" ] && "$TN" -title "$title" -message "$name" -group "claude-$sid" \
     -activate com.googlecode.iterm2 -sound default >/dev/null 2>>"$LOG"; then
  echo "  -> terminal-notifier: $title / $name" >> "$LOG"; exit 0
fi

# 2순위: iTerm OSC 9 (제목은 iTerm 이 정함). claude 프로세스의 tty 를 부모 체인에서 찾는다.
pid=$$; tty=""
for _ in 1 2 3 4 5 6; do
  t=$(ps -o tty= -p "$pid" 2>/dev/null | tr -d ' ')
  if [ -n "$t" ] && [ "$t" != "??" ]; then tty="/dev/$t"; break; fi
  pid=$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ')
  { [ -z "$pid" ] || [ "$pid" -le 1 ]; } && break
done
[ -z "$tty" ] && exit 0
clean() { tr -d '\000-\037' <<<"$1"; }
printf '\033]9;%s · %s\007' "$(clean "$title")" "$(clean "$name")" > "$tty" 2>>"$LOG" \
  && echo "  -> OSC9 fallback $tty: $title / $name" >> "$LOG"
exit 0
