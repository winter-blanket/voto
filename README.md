# Argo

마크다운 파일로 할 일과 데일리 노트를 관리하는 개인용 도구. 기록은 그냥 폴더 속 `.md` 파일이라 Obsidian·에디터·Claude Code 로 바로 열고 고칠 수 있고, Argo 는 그 위에 화면과 루틴을 얹는다.

- **맥 앱** (`mac-app/`): 터미널 window·pane 마다 붙잡은 할 일을 띄워 두는 창, 완료 기록, 메뉴바 뽀모도로
- **웹** (`web/`): 오늘 남은 할 일, 달력(완료·집중 시간·토큰), 사진, 터미널 진행 현황판
- **Claude Code 플러그인** (`claude-plugin/`):
  - `argo-notes`: 기록 규격. "이거 완료해줘" 같은 요청을 이 규격대로 처리한다
  - `/argo:start-today`: 하루 시작 루틴 (노트 생성, 미완 할 일 이월, 반복 할 일, 토큰 집계, 웹 띄우기)

## 구조

도구(이 저장소)와 기록(기록 폴더)은 따로 있다. 기록 폴더는 컴퓨터마다 하나이고, 이 저장소에는 기록이 들어오지 않는다.

```
~/.config/argo/config.json   ← 이 컴퓨터의 설정 (기록 폴더 위치 등)
<기록 폴더>/
├── todo.md                   전체 할 일
├── projects/                 상위 항목(프로젝트) 문서
├── archive/                  완료·취소한 할 일
├── daily/YYYY-MM/YYYY-MM-DD.md   데일리 노트
├── photos/                   웹에서 올린 사진
└── token-usage.json          날짜별 Claude Code 토큰·비용
```

## 설치

macOS, Xcode, Node.js 20+, Python 3, Claude Code 가 필요하다.

```bash
git clone https://github.com/winter-blanket/argo.git
cd argo
bin/argo init ~/argo-data    # 기록 폴더 + ~/.config/argo/config.json 만들기
bin/argo install             # 플러그인 연결, 웹 의존성 설치, 맥 앱 빌드·설치
```

`bin/argo` 를 PATH 에 두고 쓰려면 `ln -s "$PWD/bin/argo" /usr/local/bin/argo`.

### 설정

`~/.config/argo/config.json` (환경변수 `ARGO_CONFIG` 로 위치를 바꿀 수 있다)

```json
{
  "vault": "~/argo-data",
  "dailyRecurring": [{ "title": "주간 보고 쓰기", "project": "팀 운영" }],
  "web": { "port": 5001, "ngrokDomain": null },
  "claudeConfigDirs": ["~/.claude"],
  "terminalLayout": null,
  "calendarSync": null,
  "devServers": [],
  "modes": null,
  "defaultMode": null
}
```

| 키 | 뜻 |
| -- | -- |
| `vault` | 기록 폴더. 맥 앱 설정 화면에서도 고를 수 있다 |
| `dailyRecurring` | `/argo:start-today` 가 매일 넣는 반복 할 일 |
| `web.port` | 웹 dev 서버 포트 |
| `web.ngrokDomain` | 폰에서 볼 ngrok 고정 도메인. 없으면 `null` |
| `claudeConfigDirs` | 터미널 현황판·토큰 집계가 읽는 Claude Code 설정 폴더 |
| `terminalLayout` | 웹 현황판 배치 파일(`web/.terminal-layout.json`)의 절대 경로. 맥 앱이 이 파일로 pane 에 붙은 대화를 알아 하위 작업을 보여 준다. 없으면 `null` (이름이 할 일과 같은 대화만 연결) |
| `calendarSync` | `/argo:start-today` 가 업무 캘린더의 이번 주 일정을 구글 캘린더에 맞춰 둘 때 쓰는 원본 커넥터·캘린더·대상 구글 캘린더. 없으면 `null` (형식은 `start-today` 스킬 Step 5) |
| `devServers` | `/argo:start-today` 가 Argo 웹과 함께 띄우는 다른 개발 서버 `[{ "name", "dir", "command", "port" }]` |
| `modes`, `defaultMode` | `/argo:start-today <모드>` 의 모드별로 건너뛸 단계(예: `{ "개인": { "skip": ["calendar", "devServers"] } }`)와 인자 없이 부를 때의 모드. 없으면 모든 단계를 한다 |

## 매일 쓰기

1. Claude Code 를 열고 `/argo:start-today` — 오늘 노트가 생기고 웹이 뜬다
2. 맥 앱에서 pane 별 할 일을 보며 일하고, 끝나면 완료 버튼
3. 할 일 추가·완료·미루기는 Claude Code 에 말로 시켜도 된다 ("이거 완료해줘", "window 2 pane 1 에 올려")

## 업데이트

```bash
bin/argo update   # git pull → 플러그인·웹·맥 앱 다시 설치
```

## 개발

각 폴더의 `CLAUDE.md` 를 본다. 기록 규격의 원본은 `claude-plugin/skills/argo-notes/SKILL.md` 하나이고, 맥 앱·웹·스킬이 모두 이 규격을 따른다.

## 라이선스

MIT
