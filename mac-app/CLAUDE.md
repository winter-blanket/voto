# argo/mac-app — argo macOS 앱

기록 폴더의 데일리 노트를 화면에 띄우고 완료 처리까지 하는 macOS 네이티브 앱 (Swift/SwiftUI). 제품명은 `Argo` 로 유지한다 — 폴더명 `mac-app` 은 위치·역할 표기일 뿐이다.

이 폴더는 `argo/` 안에 있지만 데이터가 아니라 클라이언트 코드다. 할 일 문서 규격(할 일 라이프사이클, `(+N)`, `(#W paneP)` 태그 등)은 `argo/claude-plugin/skills/argo-notes/SKILL.md` 를 따르고, 이 문서는 앱 코드 작업 규칙만 다룬다.

## 구조

| 경로 | 용도 |
| --- | --- |
| `Argo/Argo.xcodeproj` | Xcode 프로젝트 (스킴 `Argo`, macOS 15+) |
| `Argo/Argo/` | 앱 소스 (`Services/`, `Views/`, `Models/`) |
| `Argo/build-and-install.sh` | 유니버설 Release 빌드 → `/Applications/Argo.app` 교체 → 재실행 |
| `argo-app-docs/` | 기획 문서 (기술 스택) |

## 데이터 경로

기록 폴더(vault)는 코드에 박지 않고 기기별 설정 파일에서 읽는다. 웹 앱·Claude 스킬과 같은 파일을 공유한다.

- 설정 파일: 환경 변수 `ARGO_CONFIG` 가 있으면 그 경로, 없으면 `~/.config/argo/config.json`.
- 앱이 읽는 키는 `vault`(절대 경로 또는 `~/` 로 시작)와 `claudeConfigDirs`(하위 작업 연결용, 없으면 `~/.claude`)·`terminalLayout`(웹 배치 파일 경로, 없으면 이름 연결만)이고, 쓰는 키는 `vault` 하나뿐이다. `dailyRecurring`·`web` 등 다른 키는 읽지 않고, 쓸 때 그대로 남긴다.
- 기록 폴더 안 구조: `daily/YYYY-MM/YYYY-MM-DD.md`, `todo.md`, `projects/<프로젝트>.md`, `archive/archived-todo.md`.

읽고 쓰기는 `Services/ArgoConfig.swift` 한 곳에 모았다(`~` 펼침, `vault` 만 바꿔 쓰기, 파일·폴더 없으면 생성). `VaultService` 가 2초마다 오늘 데일리 노트를 다시 읽을 때 설정도 함께 다시 읽어 `config`·`vaultPath`·`needsVaultSetup` 을 내놓는다. `CompletionService`·`PomodoroService` 는 경로를 따로 들지 않고 `VaultService.vaultPath` 를 그때그때 본다 — 그래서 폴더를 바꾸면 재실행 없이 다음 갱신부터 따라간다.

- 기록 폴더가 정해지지 않았거나 사라졌으면(`needsVaultSetup`) 창의 pane 자리에 폴더 고르기 안내가 뜬다.
- 설정 화면(⌘,)의 `기록 폴더` 행에서 `변경…` 으로 바꾼다. 둘 다 `Views/SettingsView.swift` 의 `VaultFolderPicker`(NSOpenPanel, 폴더만)를 쓴다.

번들 ID 는 `me.winterblanket.argo`, `DEVELOPMENT_TEAM` 은 비워 둔다 — 개발자 계정 없이 ad-hoc 서명으로 빌드된다. 개인 Xcode 상태(`xcuserdata/`)는 커밋하지 않는다.

## 하위 작업

터미널 Claude Code 대화가 제안한 후속 작업을 pane 의 할 일 카드 밑에 카드로 보여 주고 `완료` 를 받는다. 규격은 `argo-notes` SKILL.md §6, 순수 로직은 `Services/SubTaskStore.swift`(하네스 `harness/subtask`).

- 기록은 Claude 가 `argo subtask add` 로 `<기록 폴더>/subtasks/<sessionId>.md` 에 쌓는다. 앱은 쓰지 않고 읽기와 완료 표시만 한다.
- 연결: `claudeConfigDirs` 의 `sessions/*.json` 중 살아 있는 대화가 ① 웹 배치 파일(`terminalLayout`, 칸 → sessionId)이 그 window·pane 에 놓은 대화이거나 ② `name` 이 pane 할 일 제목과 같으면(웹 `autoPair` 와 같은 이름 약속) 그 대화의 `- [ ]` 줄을 그 pane 에 보인다. 완료는 대화 이름과 같은 할 일 밑에, 없으면 pane 의 첫 할 일 밑에 남긴다.
- 카드 모양은 디자인 시스템의 Compact Card(`is-compact`: 안쪽 여백 4·모서리 12) 안에 Compact Button(높이 32·모서리 8, 복사 Icon + 완료 Tertiary). `WB.compactControl`·`WB.Radius.compact`·`compactControl` 이 tokens.json 의 값이다.
- `VaultService` 가 2초마다 다시 읽을 때 함께 읽는다(`subtasks/` 폴더가 있을 때만). 완료하면(`completeSubTask`) 하위 작업 파일 줄을 `[x] (HH:mm)` 으로 바꾸고 오늘 데일리 노트의 그 할 일 바로 밑에 `  - [x] 내용` 을 단다.
- 사용자가 하위 작업 이름을 그대로 짚어 Claude 에게 시켜 끝낸 경우는 Claude 가 `argo subtask done` 으로 바로 완료 처리한다(앱의 `완료` 와 같은 기록). 앱은 파일이 바뀌면 다음 갱신에 카드를 치운다.
- 한 pane 에 8개까지 그리고 넘치면 `+N개 더` 로 접는다.

## 알림

`UNUserNotificationCenter` 는 delegate 도 카테고리 목록도 앱에 하나씩만 둔다. `setNotificationCategories` 는 목록을 통째로 갈아 끼우고, delegate 도 나중에 건 쪽만 남는다. 그래서 알림을 쓰는 서비스는 직접 등록하지 말고 `NotificationRouter.shared.register(_:handler:)` 로 카테고리와 핸들러를 맡긴 뒤 `activate()` 를 부른다. 지금은 뽀모도로 집중 끝 알림(`PomodoroService`)이 이 길을 쓴다. 매시 50분 기록 알림(`TimeNotificationService`)은 2026-10-31 에 지웠다.

## 뽀모도로

타이머는 앱에 하나뿐이고 `ArgoApp` 이 `PomodoroService` 를 `@StateObject` 로 든다. 상태는 `idle → focusing(25·50분) → overtime → resting(10분) → restOvertime → idle` 에 집중을 멈춘 `paused` 가 붙는다. 집중이 다 차면 휴식을 저절로 시작하지 않고 `쉬는 시간 시작`·`계속 집중` 버튼이 달린 알림(카테고리 `ARGO_POMODORO_FOCUS_DONE`, 라우터 경유)을 보낸다. 고르지 않거나 `계속 집중` 이면 `overtime` 으로 남아 넘긴 시간을 세고, `쉬는 시간 시작`(알림 버튼 또는 메뉴 `10분 휴식 시작`)을 고른 순간 집중 행을 그 시각으로 마감하고 휴식을 연다. 알림 응답은 알림을 보낸 그 집중이 아직 `overtime` 일 때만 받는다(userInfo `focusStart` 대조). 휴식도 다 차면 알림(버튼 없음)만 보내고 `restOvertime` 으로 남아 넘긴 시간을 센다 — `휴식 끝내기` 나 다음 집중을 시작한 시각에 휴식 행을 마감한다. `paused` 는 시각이 아니라 남은 시간을 들고, 멈출 때 그 집중 행을 마감하고 다시 시작할 때 새 행을 연다. 도는 동안 남은 시간은 카운트다운 변수가 아니라 `endsAt` 에서 계산해 맥이 잠들었다 깨어나도 맞다(자는 동안 끝났으면 예정 시각으로 마감한다). 진행 중 구간은 `UserDefaults` `pomodoro.active` 에 남겨 앱을 다시 켜면 그대로 잇는다. 집중 중 pane 할 일은 `VaultService.$paneItems` 를 구독해 모은다. 기록 형식은 `argo/claude-plugin/skills/argo-notes/SKILL.md` 의 `# 오늘 집중` 규격.

메뉴바는 SwiftUI `MenuBarExtra` 가 아니라 `NSStatusItem`(`Views/StatusBarController.swift`)이다 — `MenuBarExtra` 라벨은 글자만 그려 SF Symbol 시계와 남은 시간을 한 줄에 둘 수 없다. 쉬고 있을 땐 시계만, 집중·휴식 중엔 시계 오른쪽에 `MM:SS` 가, 집중·휴식 시간을 넘긴 `overtime`·`restOvertime` 에선 `+MM:SS` 가 1초마다 바뀐다(타이머를 `.common` 런루프 모드에 걸어 메뉴를 연 채로도 돈다). 순수 로직(`PomodoroLogic`·`FocusSection`)은 `harness/pomodoro` 하네스로 검증한다.

## 빌드·테스트

- 빌드: `cd argo/mac-app/Argo && xcodebuild -project Argo.xcodeproj -scheme Argo -configuration Debug build 2>&1 | tail -3` → 성공 시 `** BUILD SUCCEEDED **`.
- 설치까지: `Argo/build-and-install.sh` (`--no-run` 이면 실행은 생략).
- 테스트 타깃이 없다. 순수 로직(`TodoParser`, `PaneTagRewriter`, `PomodoroLogic`, `FocusSection`, `ArgoConfig` 등)은 standalone `swiftc` 하네스로 검증한다.
- 보관된 하네스는 `Argo/harness/<이름>/main.swift` 에 두고 `Argo/harness/run.sh` 로 돌린다 (`./harness/run.sh <이름>` 처럼 하나만도 된다). 지금은 `pomodoro`·`config` 두 개다. 하네스는 Xcode 타깃에 등록하지 않으므로 앱 빌드에 끼어들지 않는다.
  - `cd Argo/Argo && swiftc -enable-bare-slash-regex <필요한 소스.swift...> /tmp/x/main.swift -o /tmp/x/run && /tmp/x/run`
  - 엔트리 파일명은 반드시 `main.swift` (아니면 "expressions are not allowed at the top level").
  - `/regex/` 리터럴이 있으면 `-enable-bare-slash-regex` 필요.

## 새 소스 파일 추가

`project.pbxproj` 는 파일시스템 동기화 그룹이 아니라 사람이 읽는 순차 UUID를 쓴다 (`A1000001`+ buildFile, `A2000001`+ fileRef, `A3xxxxxx` 그룹, `A5000001` Sources phase). 새 파일은 네 곳(PBXBuildFile / PBXFileReference / 해당 그룹 children / Sources build phase)에 모두 등록해야 `xcodebuild` 가 인식한다. `A2000010` 은 `Argo.app` 이라 fileRef 번호에서 건너뛴다.

## 디자인 시스템

- 정본은 공용 디자인 시스템(Winter Blanket, 로컬 사본 `my-projects/utils/common/design-system/`). 이 폴더의 `design-system/` 은 복사본이라 직접 고치지 않는다. 값의 기준은 `design-system/winterblanket.css`, 코드가 읽을 값은 `design-system/tokens.json` 이다.
- 화면 코드는 `Argo/DesignSystem.swift` 의 `WB`(색·간격·모서리·글자)만 쓴다. 색·글자 크기·모서리 값을 뷰에 직접 적지 않는다. `WB` 의 숫자는 tokens.json 에서 옮긴 것이라, 동기화 때 tokens.json 과 다시 맞춘다.
- 앱은 항상 밝은 테마다. 세 겹으로 고정한다: `ArgoApp.init` 의 `NSApplication.shared.appearance = .aqua`(첫 창이 그려지기 전), 창·설정의 `.preferredColorScheme(.light)`(SwiftUI 색). `NSApp` 은 `App.init` 에서 nil 이라 부르면 크래시하므로 `NSApplication.shared` 를 쓴다. 첫 창이 뜬 뒤에 고정하면 어두운 모드로 한 번 그려졌다 바뀌어 깜빡인다. `WB` 의 색은 밝은·어두운 값이 한 쌍이라, 나중에 고정을 풀면 기기 설정을 따른다.
- 글꼴은 Freesentation 4종(Regular·Medium·SemiBold·Bold)을 앱에 번들했다(`Argo/Fonts/`, woff2 를 TTF 로 변환). 앱 시작 때 `WB.registerFonts()` 가 등록한다. 제목 글꼴 Hahmlet 은 앱 안에 제목이 없어 넣지 않았다. 글꼴 저작권 안내는 `font-licenses.txt` 를 앱 리소스에 함께 넣었다.
- 마지막 동기화: 2026-12-26 (정본 version 1798282223-0c01).
