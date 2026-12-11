# voto — 개발 가이드

Voto 도구 저장소(`github.com/winter-blanket/voto`, public). 마크다운 할 일·데일리 노트를 다루는 맥 앱·웹·Claude Code 플러그인이 들어 있다. 사용자 안내는 `README.md`.

## 가장 중요한 규칙: 기록을 이 저장소에 넣지 않는다

이 저장소는 public 이다. 사용자의 할 일·데일리 노트·사진·토큰 기록은 저장소 밖 기록 폴더(설정 `vault`)에만 있다.

- 코드·문서·테스트 픽스처에 실제 기록 내용, 실제 프로젝트 이름, 개인 경로(`/Users/<이름>/...`), 회사 이름을 쓰지 않는다. 예시는 `개인`·`회사`·`/Users/me/...` 처럼 일반적인 값으로.
- 컴퓨터마다 다른 값(경로·포트·도메인·소속)은 코드에 박지 않고 설정 파일에서 읽는다.
- 커밋 전에 `git diff --cached` 로 개인 정보가 섞이지 않았는지 본다.

## 폴더

| 경로 | 내용 | 가이드 |
| -- | -- | -- |
| `claude-plugin/skills/voto-notes/SKILL.md` | **기록 규격의 원본(SSOT)**. 맥 앱·웹·스킬이 모두 따른다 | — |
| `claude-plugin/skills/start-today/` | 하루 시작 루틴 스킬 | — |
| `claude-plugin/hooks/` | voto-guard mod (Voto 웹 서버 보호) | `claude-plugin/voto-guard.md` |
| `mac-app/` | macOS 앱 (Swift/SwiftUI, Xcode 프로젝트 `Voto/`) | `mac-app/CLAUDE.md` |
| `web/` | 웹 (Next.js) | `web/CLAUDE.md` |
| `templates/` | `voto init` 이 복사하는 빈 기록 폴더, 설정 예시 | — |
| `bin/voto` | init·install·update·config 도우미 | — |
| `claude-notify/` | Claude Code 알림 커스텀 (Voto 와 별개, `install.sh` 로 따로 설치) | `claude-notify/README.md` |

## 설정 파일 계약

맥 앱·웹·스킬·voto-guard 가 같은 파일을 읽는다. 키를 바꾸면 네 곳과 `README.md`·`templates/config.example.json`·`voto-notes` §0 을 함께 고친다.

- 위치: 환경변수 `VOTO_CONFIG`, 없으면 `~/.config/voto/config.json`
- 키: `vault`, `workspaces`, `dailyRecurring`, `web.port`, `web.ngrokDomain`, `claudeConfigDirs`, `calendarSync`·`devServers`·`modes`·`defaultMode`(스킬만 읽는다)
- 경로 값은 `~/` 로 시작할 수 있다 — 읽는 쪽에서 홈 폴더로 펼친다.

## 규격을 바꿀 때

`voto-notes/SKILL.md` 를 먼저 고치고, 그 규격을 읽고 쓰는 코드(맥 앱 `Services/`, 웹 `lib/`)와 `start-today` 를 맞춘다.

## 확인

```bash
node claude-plugin/tests/logic.test.mjs                 # voto-guard 판정 로직
(cd web && npm test && npx tsc --noEmit && npm run lint) # 웹
(cd mac-app/Voto && xcodebuild -project Voto.xcodeproj -scheme Voto -configuration Debug build | tail -3)
```

## 커밋

커밋·push 는 GitHub 계정 `winter-blanket` 으로 한다.
