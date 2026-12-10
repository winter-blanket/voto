# claude-notify

Claude Code 가 응답을 끝내거나 내 입력을 기다릴 때 **바로** macOS 알림을 띄운다. 기본 알림을 대신한다.

| 상황 | 제목 | 본문 |
| -- | -- | -- |
| 응답 완료 | ✅ 응답 완료 | 세션 이름 |
| 권한 승인 대기 | 🔐 승인 필요 | 세션 이름 |
| 입력 대기 | ⭐ 입력 필요 | 세션 이름 |

- 세션 이름은 `/rename` 으로 지정한 이름을 먼저 쓰고, 없으면 자동 이름 → 작업 폴더 이름. 알림마다 새로 읽으므로 `/rename` 직후 바로 반영된다.
- 알림을 누르면 iTerm 으로 넘어간다. 같은 세션의 이전 알림은 새 알림으로 바뀐다.
- 기본 알림은 끈다(`preferredNotifChannel: notifications_disabled`). 기본 알림은 제목이 "경고"로 뜨고, 입력 대기가 한동안 이어진 뒤에야 온다.

## 왜 terminal-notifier 인가

iTerm 이 지원하는 알림 시퀀스(OSC 9)는 제목을 정할 수 없고(항상 "경고"), 제목을 정하는 OSC 777 은 iTerm 이 무시한다. 그래서 terminal-notifier 로 macOS 알림을 직접 보낸다. terminal-notifier 가 실패하면(권한 없음 등) OSC 9 로 대신 보낸다.

## 설치

macOS, Homebrew, `jq`, Claude Code 가 필요하다.

```bash
cd voto/claude-notify
./install.sh                          # $CLAUDE_CONFIG_DIR, 없으면 ~/.claude
./install.sh ~/.claude ~/.claude-work # 설정 폴더가 여러 개면 모두 적는다
```

- terminal-notifier 를 설치하고, 알림 권한 요청 창을 띄운다 → **허용**. 창이 안 뜨면 시스템 설정 → 알림 → terminal-notifier 에서 켠다.
- `<설정 폴더>/hooks/claude-notify.sh` 가 이 폴더의 `notify.sh` 를 가리키는 링크라서, 이후에는 `git pull` 만 하면 바뀐 내용이 적용된다.
- `settings.json` 에 Stop·Notification 훅을 넣는다. 기존 설정은 그대로 두고, 바꾸기 전 파일을 `settings.json.bak-claude-notify` 로 남긴다. 여러 번 실행해도 훅이 겹치지 않는다.
- 이미 실행 중인 Claude Code 세션은 `/hooks` 를 한 번 열거나 재시작해야 적용된다.

제거: `./uninstall.sh [설정 폴더 ...]`

## 바꾸기

- 제목 문구·이모지: `notify.sh` 의 `case` 블록
- 알림 스타일·소리 켜고 끄기: 시스템 설정 → 알림 → terminal-notifier
- 알림이 안 올 때: `CLAUDE_NOTIFY_LOG=1` 을 `settings.json` 의 `env` 에 넣으면 `<설정 폴더>/hooks/claude-notify.log` 에 기록이 남는다.

## 참고

- 알림 아이콘은 terminal-notifier 기본 아이콘이다. 아이콘을 iTerm 으로 바꾸던 `-sender` 옵션은 macOS 알림 프레임워크에서 더 이상 동작하지 않는다.
- terminal-notifier 를 터미널에서 처음 바로 실행하면 macOS 가 권한을 묻지 않고 막는다. `install.sh` 가 앱으로 한 번 열어 권한 요청 창을 띄우는 이유다.
