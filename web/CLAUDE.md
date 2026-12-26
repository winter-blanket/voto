@AGENTS.md

# web — Argo 웹

Argo 의 웹 화면. 공개 저장소 `argo`(루트는 이 폴더의 한 단계 위)의 `web/` 이다. 화면은 `/` 하나다 — 기록 폴더의 할 일·노트를 본다. 오늘 남은 할 일, 그 달의 달력, 오늘 완료한 할 일이 위에서 아래로 이어지고, 넓은 화면에서는 그 옆에 `todo.md` 의 전체 할 일이 함께 선다. 할 일은 읽기 전용이고, 사진만 올리고 지울 수 있다(현황판의 window·pane 태그 바꿔 쓰기는 예외 — 아래 참고).

이 폴더 자체가 Next.js 앱 루트다. 기록 규격의 원본(SSOT)은 저장소 루트 기준 `claude-plugin/skills/argo-notes/SKILL.md` 이다.

## 기록 폴더와 설정 파일

기록(마크다운·사진·토큰 기록)은 저장소 밖 기록 폴더에 있고, 위치는 컴퓨터마다 다르다. 그래서 경로를 코드에 박지 않고 기기별 설정 파일에서 읽는다 — 맥 앱·Claude 스킬과 같은 파일이다.

- 설정 파일: 환경변수 `ARGO_CONFIG`, 없으면 `~/.config/argo/config.json`
- 키: `vault`(기록 폴더, 절대 경로 또는 `~/...`), `dailyRecurring`(웹은 안 씀), `web.port`(기본 5001), `web.ngrokDomain`(기본 null), `claudeConfigDirs`(기본 `["~/.claude"]`)
- 기록 폴더 구조: `daily/YYYY-MM/YYYY-MM-DD.md` · `todo.md` · `projects/*.md` · `archive/` · `photos/YYYY-MM/` · `token-usage.json`

앱 코드는 `lib/argo-config.ts`(서버 전용)로 읽는다. 매 호출마다 파일 수정 시각만 보고 바뀌었을 때만 다시 파싱하므로, 설정을 고치면 서버를 다시 띄우지 않아도 다음 요청부터 따라온다. 경로는 `vaultPaths()` 가 기록 폴더 기준으로 만든다 — `lib/daily-note.ts`·`todo-file.ts`·`photos-store.ts`·`token-usage-store.ts` 가 이걸 쓴다. npm 스크립트와 `next.config.ts` 는 TypeScript 를 바로 못 읽는 자리라 같은 약속을 순수 JS 로 읽는 `scripts/argo-config.mjs` 를 쓴다(웹 설정만). 설정 키를 바꾸면 둘을 함께 고친다.

설정 파일이 없거나 깨졌거나 기록 폴더가 없으면 홈 화면 대신 설정 안내(`components/SetupNotice.tsx`)를 그린다 — 어느 파일을 만들면 되는지와 최소 예시만 보여 준다.

`.terminal-layout.json`(현황판 배치, sessionId 라 금방 바뀐다)만은 기록 폴더가 아니라 이 폴더에 둔다(gitignore).

## 스택

Next.js 16(App Router) + TypeScript + Tailwind v4 + 공용 디자인 시스템(Winter Blanket). Supabase·인증·DB는 쓰지 않는다.

핸드폰으로 볼 때 `allowedDevOrigins` 가 없으면 dev 서버가 `/_next/*` JS 청크를 403 으로 막아, 화면은 뜨는데 하이드레이션이 안 돼 버튼이 죽는다. 사설망 대역과 설정의 `web.ngrokDomain` 을 `next.config.ts` 가 허용한다. IP 대역이 바뀌면 거기 추가한다.

배포하지 않는다. 기록이 개인 자료이므로 로컬 `npm run dev` 로만 본다.

## 실행

| 명령 | 용도 |
| --- | --- |
| `npm run dev` | 개발 서버 — 설정의 `web.port`(기본 5001). `scripts/dev.mjs` 가 띄운다 |
| `npm run dev -- -p 3107` | 다른 포트로 띄우기 — 뒤에 붙인 포트가 설정보다 앞선다 |
| `npm run dev:lan` | 같은 Wi-Fi 의 핸드폰에서 보려고 `0.0.0.0` 으로 띄우기 |
| `npm run tunnel` | 설정의 `web.ngrokDomain` 으로 `web.port` 를 연다(`scripts/tunnel.mjs`). 도메인이 없으면 안내만 하고 끝낸다 |
| `npm run build` / `npm start` | 빌드 · 빌드한 앱을 `web.port` 로 띄우기(`scripts/start.mjs`) |
| `npm run lint` | 린트 |
| `npm run sync:tokens` | `design-system/winterblanket.css` → `design-system/tokens.json` 재생성 |
| `npm test` | Node 내장 테스트 러너(`node --test`)로 `lib/*.test.ts` 실행. `TZ=Asia/Seoul` 로 고정해 돌린다 |

기본 포트를 5001 로 둔 것은 5000 을 macOS AirPlay 리시버(ControlCenter)가 이미 잡고 있어서다. 폰 즐겨찾기와 ngrok 고정 도메인이 그 포트에 걸리므로 한번 정한 포트는 되도록 바꾸지 않는다.

폰에서 볼 때는 ngrok 고정 도메인으로 여는 편이 안정적이다 — `npm run dev` 와 `npm run tunnel` 을 함께 띄운다. LAN IP(`dev:lan`)는 공유기 무선 격리에 막히거나 DHCP 로 주소가 바뀐다. ngrok 무료 플랜은 에이전트를 하나만 띄울 수 있다.

## 디자인 시스템

- 정본: https://claude.ai/code/artifact/f4afd32d-94cd-42bb-b61f-39de2e99af21 (로컬 사본: `my-projects/utils/common/design-system/`). 값(색·글자·간격·모서리)의 유일한 기준은 `design-system/winterblanket.css` 다.
- `design-system/` 은 복사본이다. 직접 수정하지 않는다. "디자인 시스템 동기화" 요청을 받으면 `winterblanket.css`·`fonts.css`·`font-licenses.txt`·`build-tokens.mjs`·`README.md` 를 다시 덮어쓰고 `npm run sync:tokens` 를 돌린다. 이름이 바뀐 클래스·변수를 쓰는 코드를 찾아 함께 고친다.
- `app/globals.css` 는 `--wb-` 변수를 Tailwind 이름(`bg-primary`, `text-h1`, `p-md`, `rounded-lg` ...)에 이어 주는 다리다. 값은 여기서 정하지 않는다. 코드에서 hex/px 직접 지정 금지.
- 반투명한 면(서랍·메뉴·버튼)은 `wb-surface` + 단계(`wb-level-2`·`wb-level-3`·`wb-level-primary`). Surface 안에 Surface 를 넣지 않는다. 카드는 `wb-card`(`components/Card.tsx`), 버튼은 `wb-button`(`components/Button.tsx`).
- `wb-` 의 CSS 는 `components` 층에 불러온다(`@import ... layer(components)`). 그래야 Tailwind 유틸리티(`p-compact` 등)가 이긴다.
- Primary 는 노랑이라 그 위의 글자는 반드시 `text-on-primary`, 노랑 바탕이 아닌 곳의 강조 글자는 `text-link`. 흰 글자(`text-surface`)를 노랑 위에 쓰지 않는다.
- 밝은·어두운 테마는 화면 오른쪽 아래 버튼(`components/ThemeToggle.tsx`)으로 바꾼다. 고른 값은 `localStorage`(`argo-theme`)에 남고, 한 번도 안 골랐으면 기기 설정을 따른다(`app/layout.tsx` head 의 스크립트가 `data-theme` 을 정한다). 사진 위 글자처럼 늘 흰색이어야 하는 곳만 `text-white`.
- 글꼴(Hahmlet·Freesentation·Tossface)은 `design-system/fonts.css` 가 외부 CDN 에서 가져온다. 서비스 어딘가에 출처를 적어야 한다(`design-system/font-licenses.txt`).
- 마지막 동기화: 2026-12-26 (정본 version 1798279739-d5bd).
- `max-w-2xl` 같은 t-shirt 폭 유틸은 간격 토큰과 키가 겹쳐 깨진다. 전용 토큰 `max-w-narrow` / `max-w-content` / `max-w-wide` 를 쓴다.
- 기본은 mobile 이다. `app/layout.tsx` 가 본문을 폰 폭(`max-w-mobile`, 28rem)으로 가두고 가운데 정렬하며, 남는 좌우는 `sm`(640px)부터 한 톤 어두운 `gutter` 로 깔아 가운데 기둥이 폰 화면처럼 읽히게 한다. `lg`(1024px)부터만 폭이 `max-w-wide`(72rem)로 풀리고, 칸을 나누는 일은 화면이 한다 — 레이아웃은 가두는 폭만 정한다. 달력 상세 서랍(`SideDrawer`)은 이 기둥과 상관없이 화면 오른쪽에 붙는다.
- 화면(`/`)은 위에서부터 오늘 남은 할 일 → 달력 → 오늘 완료한 할 일 순 — 시선 순서가 곧 시간 순서다. 화면 안에 최상위 타이틀은 두지 않는다. 옛 주소 `/monthly` 는 보던 달만 들고 `/?month=` 로 넘긴다.
- `lg`(1024px)부터는 두 칸으로 갈라진다(`lg:grid-cols-2`). 왼쪽은 폰에서 보던 그 기둥 그대로(오늘 할 일·달력·완료 할 일), 오른쪽은 `todo.md` 의 전체 할 일이다. 두 칸 폭은 똑같다 — 한때 왼쪽을 좁게(`4fr_6fr`) 뒀는데 할 일 이름이 두 줄로 꺾여 읽기 힘들었다. 기둥이 `max-w-wide`(1152px)로 묶여 있어 칸을 똑같이 두면 각 536px 다. 두 칸 머리에 `오늘 할 일`·`전체 할 일` 제목(`text-h2`)을 같은 높이로 달아 어느 칸이 무엇인지 밝히되, 제목은 `lg` 부터만 보인다 — 폰에서는 최상위 타이틀을 두지 않는다는 규칙 그대로다. 칸 사이는 `gap-2xl`(48px)로 떼어 두 목록이 섞여 보이지 않게 한다. 오른쪽 칸은 `lg` 미만에서 아예 그리지 않아 폰 화면은 이전과 똑같다.
- 화면 맨 위에는 한 줄을 통째로 쓰는 터미널 진행 현황판(`components/TerminalStatus.tsx`)이 선다 — 두 칸 그리드 바깥 줄에 따로 둬서(`main` 은 세로 flex, 두 칸은 그 안의 그리드) `col-span` 에 기대지 않는다. 터미널(Warp)과 같은 모양의 window·pane 판이고, 창을 여러 Desktop 에 흩어 두면 알림만으로는 어느 창이 끝났는지 모르는 문제를 보조 모니터·폰에 늘 띄워 두는 이 화면에서 풀려는 것이다.
- 칸에는 그 칸에 올린 **할 일**과 그 칸에 놓은 **Claude Code 창**이 놓인다. 할 일 하나가 카드 하나라 한 칸에 할 일을 여러 개 올리면 카드가 세로로 쌓이고(이때만 카드가 제 높이, 하나면 칸 높이를 채운다), 카드 색은 모두 그 칸 창의 진행 상태다. 할 일 없이 창만 놓인 칸은 창 이름 카드 하나다. 한때 칸 하나를 카드 하나로 묶어 둘째 할 일부터 제목 아래 작은 줄로 넣었는데, 할 일이 합쳐진 한 장으로 읽혀 걷어냈다. 할 일은 데일리 노트의 window·pane 태그 `(#W paneP)`(`argo-notes` 규격 §3.3)가 원본이라, "window 1 pane 2 에 올려" 라는 말에 Claude 가 태그를 붙이면 판에 곧바로 뜬다. 창은 사용자가 끌어다 놓은 짝이라 배치 파일에 둔다. 창 이름(`/rename`)을 할 일 이름과 똑같이 지어 두면 끌지 않아도 그 칸에 저절로 놓인다(`autoPair` — 판을 읽을 때 비었거나 닫힌 창이 남은 칸에만, 아직 어느 칸에도 없는 창을 붙이고 배치 파일에도 적는다). 창은 다시 열 때마다 sessionId 가 바뀌어 끌어 놓은 짝이 금방 끊기지만 이름은 남기 때문이다. 이름이 같은 창을 그 칸에서 `숨기기` 로 빼도 할 일이 칸에 남아 있으면 곧바로 다시 붙는다. 할 일 카드에 마우스를 올리면 그 칸에 붙은 창 이름이 나온다. 완료된 창의 경과 시간은 칸의 맨 위 카드에만 단다. 엮는 규칙은 `lib/terminal-layout.ts`(순수, 테스트 `lib/terminal-layout.test.ts`).
- 창 상태의 출처는 Claude Code 가 창마다 직접 쓰는 `<Claude 설정 폴더>/sessions/<pid>.json`(`status`: `busy`·`waiting`·`idle`)이라 훅을 걸지 않는다. Claude 설정 폴더는 설정의 `claudeConfigDirs` 전부와, 웹 서버에 `CLAUDE_CONFIG_DIR` 이 걸려 있으면 그 폴더다(`lib/terminal-sessions-store.ts`). 문서화되지 않은 내부 파일이라 모르는 값은 완료로 읽는다. 창 이름은 대화 기록 jsonl 끝 256KB 에서 찾은 제목(`/rename` 이름 → `custom-title` → `ai-title` → 기본 이름 순)이다. 죽은 pid 의 파일은 거른다.
- 색: 진행 중 `primary`(`on-primary` 글씨), 응답 필요 `warning`, 완료 흰 카드(`surface`), 창을 아직 놓지 않은 할 일도 흰 카드. 창이 붙었는지는 테두리가 가른다 — 붙어 있으면 실선(글자색), 없으면 점선, 둘 다 2px(`CardFrame`). 옛 1px 회색 테두리는 잘 안 보여 바꿨다. CSS `dotted` 는 점 간격을 못 넓혀 SVG 선(길이 0 대시 + 둥근 끝)으로 그리고, 실선도 같은 SVG 라 두 카드의 안쪽 여백이 같다. 카드에는 제목과, 완료면 끝난 지 얼마나 됐는지만 둔다(작업 폴더·번호 없음 — 자리가 번호다). 색의 뜻은 `터미널` 제목 옆 범례가 밝힌다. 카드 면은 스퀘어클(`Card`)이 아니라 `rounded-lg` 다 — `.squircle-inner` 의 흰 배경이 레이어 밖 CSS 라 `bg-*` 유틸이 이기지 못한다.
- window 는 번호로 부르고 태그의 `#W` 와 같은 번호다. 태그가 가리키는 window 가 판에 없으면 저절로 만들고, pane 개수는 태그가 가리키는 가장 큰 pane 번호까지만 늘린다(판은 되도록 작게). `window 추가` 는 끝 번호 다음 번호로 pane 1개짜리를 만들고, window 칸 오른쪽 위 톱니에서 pane 개수(1~4)를 고르거나 window 를 지운다. pane 은 window 안에서 `lg` 부터 가로 한 줄(`flex-row`, 칸마다 `flex-1`)이고, 폰(`lg` 미만)에서는 세로로 쌓는다(`flex-col`) — 폰 폭(28rem) 기둥에 칸을 가로로 늘어세우면 pane 이 셋만 돼도 카드 제목이 몇 글자 안 남는다. `숨기기` 왼쪽 `레이아웃 바꾸기` 버튼은 이 배치를 가로 한 줄 ↔ 세로 쌓기로 손으로 뒤집어 고정한다 — 아이패드 미니 같은 작은 보조 모니터에서 폭만으로는 원하는 배치가 안 나와서다. 고른 배치는 기기마다 달라 그 브라우저 `localStorage`(`argo:pane-layout`)에만 기억하고, 고른 적이 없으면 화면 폭을 따른다. 버튼은 다른 판 조작 버튼처럼 `lg` 부터만 보인다.
- 카드 옮기기(HTML5 드래그 앤 드롭 — 마우스 전용이라 진열은 맥에서 한다): 칸의 할 일 카드는 그 할 일 하나만 움직인다 — 다른 칸에 놓으면 태그만 그 칸으로 옮기고(두 칸의 창과 다른 할 일은 그대로), `숨기기` 나 오늘 할 일 목록에 놓으면 태그를 떼어 목록으로 돌아간다(창은 칸에 남는다). 창만 놓인 카드끼리는 할 일 태그와 창을 통째로 맞바꾸고, 그 카드를 `숨기기` 에 놓으면 창이 숨긴 창이 된다 — 할 일이 붙은 칸의 창을 빼려면 할 일을 먼저 내린다. 오늘 할 일 목록의 카드(`DraggableTodo`)를 칸에 놓으면 태그가 붙어 판으로 올라가고, 그 칸에 있던 할 일도 그대로 남는다(한 칸에 여럿). 오늘 할 일 목록(`TodayDropZone`, `오늘 할 일` 제목까지 감싼다)은 판의 칸에서 온 카드에만 반응한다(출처 종류를 `application/x-argo-card-<kind>` 빈 형식으로 따로 실어 dragover 에서 가른다). 목록이 판 바깥 컴포넌트라 조작은 `argo:board-action` 이벤트로 현황판에 넘겨 현황판의 `act` 가 보낸다(막 고친 판을 옛 응답으로 되돌리지 않는 장치를 함께 타게). pane 을 줄이거나 window 를 지울 때도 사라지는 칸의 할 일은 태그를 뗀다. 끌고 가는 카드의 출처는 `lib/card-drag.ts` 가 전용 형식(`application/x-argo-card`)으로 dataTransfer 에 싣는다 — 목록과 판이 서로 다른 컴포넌트라서다.
- 어느 칸에도 놓이지 않은 창은 모두 숨긴 창이다 — 창을 새로 열면 무슨 할 일인지 아직 모르니 숨긴 채 두고, `숨기기` 를 눌러 펼친 `숨긴 창` 칸에서 필요한 창을 칸으로 끌어낸다(그 칸의 원래 창은 숨긴 창이 되고 할 일은 그대로다).
- 칸에 놓은 창(sessionId)과 window·pane 판은 브라우저 저장소가 아니라 이 폴더의 `.terminal-layout.json`(gitignore)에 저장한다 — 보조 모니터와 폰이 같은 판을 봐야 한다. 판은 노트 태그·배치 파일·창 상태 세 원본을 `lib/terminal-board-store.ts` 가 엮어 만들고, 화면은 `GET /api/terminal-board` 를 2초마다 묻고 조작 하나를 `POST` 로 보낸다(노트 먼저, 배치 나중에 쓴다). 노트를 고칠 때는 줄 번호와 제목을 함께 대조해, 그사이 줄이 밀렸으면 같은 제목의 남은 할 일을 다시 찾는다(`editPaneTags`). 조작 뒤에는 `router.refresh()` 로 아래 오늘 할 일 목록도 맞춘다. 여기서 막 고친 판은 조작이 끝날 때까지 옛 응답으로 되돌리지 않는다. `터미널` 제목·범례·`숨기기`·`window 추가` 는 `lg` 부터만 보인다.
- 오늘 할 일 목록은 `lib/daily-note.ts` 가 기록 폴더의 `daily/YYYY-MM/YYYY-MM-DD.md` 의 `# 오늘 할 일` 을 파싱해 그린다. 매 요청마다 읽는다(`force-dynamic`). 웹이 노트를 고치는 일은 현황판에서 카드를 옮길 때 window·pane 태그를 바꿔 쓰는 것 하나뿐이다.
- 전체 할 일 목록은 `lib/todo-file.ts` 가 기록 폴더의 `todo.md` 를 파싱해 `components/TodoBacklog.tsx` 가 그린다. `### 제목` 이 프로젝트, 그 아래가 할 일이다. 기록 폴더 하나가 컴퓨터 하나의 기록이라 소속 층은 없다(옛 `# 소속` 제목은 건너뛰고 읽는다). 프로젝트 제목 앞에 적힌 할 일은 이름 없는 묶음으로 맨 위에 온다. 그다음 Favorite 을 먼저 놓고 프로젝트 이름 가나다순이다. Favorite 은 todo.md 가 아니라 상위 항목 문서(`projects/<이름>.md`) frontmatter 의 `favorite: true` 라 프로젝트마다 문서를 열어 읽는다 — 같은 frontmatter 의 `status` 도 함께 읽는다. 맨 위로 올라온 이유가 보이게 Favorite 제목 옆에만 채운 별(`Star`, `fill-primary`)을 붙인다. 할 일이 없는 프로젝트도 진행 중(`status` 가 `Done` 이 아님)이면 카드 없이 제목만 남긴다 — 들고 있는 프로젝트 전부가 한눈에 보이게 한다. `status: Done` 이거나 상위 항목 문서가 없는(지운) 프로젝트는 할 일이 없으면 덜어낸다. 프로젝트 하나를 카드 하나로 묶고 안에서는 1px 선으로 나눈다(`진행중` 묶음과 같은 모양) — 할 일 하나당 카드 하나로 두면 수십 개가 늘어선다. 할 일 줄 규격은 데일리 노트와 같아서 `parseTodoItem` 을 양쪽이 같이 쓴다.
- 오늘 할 일은 프로젝트 이름으로 묶어 할 일 하나당 카드 하나로 그린다. window·pane 태그가 붙은 남은 할 일은 여기서 빠지고(`dropBoardTodos`) 맨 위 현황판의 칸에 카드로 올라간다 — 한때 그런 할 일을 맨 위 `진행중` 그룹으로 따로 모았는데, 현황판이 그 역할을 맡으면서 걷어냈다. 그래서 여기에는 아직 어느 pane 에도 올리지 않은 할 일만 남고, 끌어서 현황판 칸에 놓을 수 있다. 완료·취소한 할 일은 태그가 있어도 `완료 할 일` 로 내려간다.
- 달력(`MonthlyCalendar`)은 `readMonthlyRecord` 가 읽은 날짜별 완료 할 일과 `readMonthlyPhotos` 가 읽은 사진을 한 판에 함께 그린다. 보는 달은 `?month=YYYY-MM`. 완료 순서는 `# 오늘 일기` 표에 적힌 순서를 따르고, 취소(`[-]`)는 완료로 세지 않는다.
- `lg` 부터 칸 아래쪽(날짜와 같은 `xs` 여백)에는 그날 끝낸 집중 시간의 합을 시간 단위(`3.5시간`, 소수 첫째 자리, `.0` 은 뗌)로 적는다. 완료수와 한 덩어리로 가운데 정렬하면 완료수가 위로 밀려 `absolute` 로 따로 띄운다 — 완료수는 집중 기록이 있든 없든 칸 정가운데다. `lg` 미만은 기둥이 폰 폭이라 칸이 48~57px 뿐이어서 둘이 겹쳐 그리지 않는다(서랍에서 본다). 아래 여백은 인라인 스타일이다 — `bottom-xs` 가 없는 낡은 스타일시트를 든 탭에서 칸 가운데로 떨어진 일이 있었다. 원본은 Argo 맥 앱 뽀모도로가 쓰는 데일리 노트 `# 오늘 집중` 표(`argo-notes` 규격 §5.4)이고 `lib/focus-log.ts`(순수, 테스트 `focus-log.test.ts`)가 읽는다. 아직 도는 집중과 휴식은 합에 넣지 않는다. 집중만 있는 날도 흰 카드로 세운다. 서랍의 `이날 집중 기록` 은 구간 하나당 카드 하나 — 시각·구분·길이(도는 중이면 `진행 중`)와 그 집중 동안 pane 에 있던 할 일이다. 휴식 카드는 흐린 글씨다.
- 칸 모양은 네 가지다. 사진과 완료가 모두 있으면 사진 위에 반투명 검정(`bg-black/45`)을 깔고 날짜·완료수를 흰색으로. 사진만 있으면 위쪽에만 띠를 깔아 날짜만 읽히게 한다 — 완료가 있는 날과 한눈에 갈린다. 사진 없이 완료만 있으면 흰 카드에 검정 날짜·빨간 완료수. 둘 다 없으면 카드 없이 옅은 날짜만 둔다. 날짜는 `text-label-light`, 완료수는 `text-label-bold` 로 굵기가 갈린다. 빈 날도 눌러서 사진을 올릴 수 있다.
- 달력 바로 위에 `할일로 보기`(기본)·`토큰으로 보기` 탭이 선다. 탭은 주소 `?view=tokens` 에 실어 달을 넘겨도 보던 쪽이 유지된다. `토큰으로 보기`(`TokenCalendar`)는 같은 판(`CalendarGrid`)에 완료 수 대신 그날 Claude Code 신규 토큰(입력 + 캐시 쓰기 + 출력)을 짧게(`2.8M`) 적는다 — 캐시 읽기는 매 턴 다시 보내는 맥락이라 더하면 수억으로 부풀어 따로 둔다. 날짜를 누르면 서랍에 신규 토큰·캐시 읽기·API 환산 비용과 모델별 내역(비용 큰 순)이 나온다. 기록이 없는 날은 누를 수 없다.
- 토큰 기록의 원본은 기록 폴더의 `token-usage.json`(날짜 → 모델 → calls·input·cacheWrite·cacheRead·output·usd)이고, `scripts/token-usage.py` 가 설정의 `claudeConfigDirs` 마다 `<폴더>/projects` 대화 기록을 읽어 시작일부터 어제까지 빠진 날만 채운다(start-today 루틴). 시작일은 결과 파일의 `start` 이고, 파일이 아직 없는 컴퓨터에서는 어제로부터 30일 전으로 잡아 적는다 — Claude Code 가 대화 기록을 기본 30일만 남겨 그보다 앞은 대개 셀 것이 없다. 스크립트도 같은 설정 파일을 읽는다(Python). 한번 적은 날은 다시 세지 않는다 — Claude Code 가 오래된 대화 기록을 지워 나중에 세면 값이 줄어든다. 가격표는 스크립트 안에 있고 비용은 계산한 시점 단가로 굳어 저장된다. 하루 경계는 새벽 5시.
  같은 파일의 날짜별 `weekly`(`{pct, partial}`)는 Max 요금제 7일 한도 중 그날 쓴 비율이다. 출처는 상태 줄 래퍼 `scripts/rate-limit-tap.mjs` — Claude 설정 폴더의 `settings.json` 에서 `statusLine.command` 를 `node <경로>/rate-limit-tap.mjs [원래 상태 줄 명령]` 으로 걸면, 래퍼는 상태 줄 입력의 `rate_limits.seven_day`(`used_percentage`·`resets_at`)를 `$CLAUDE_CONFIG_DIR/rate-limit-log.jsonl` 에 쌓은 뒤 입력을 그대로 원래 명령(적지 않으면 `hud/omc-hud.mjs` 가 있을 때 그것)에 넘긴다. 래퍼는 Argo 설정을 읽지 않고, `token-usage.py` 가 `claudeConfigDirs` 중 이 기록이 있는 폴더를 모두 합쳐 읽는다. 한 주간 창 안의 사용률은 줄지 않아, 창마다 엇갈려 들어오는 낡은 값은 커질 때만 적어 거른다. 하루 몫은 창별 '그날 끝 값 − 시작 값' 의 합이고, 기록을 켠 첫날처럼 시작 값을 모르면 `partial` 로 두어 화면에 `N% 이상` 으로 쓴다. Claude Code 가 주는 값이 정수 % 라 하루 몫도 1% 단위로 거칠고, claude.ai 앱 사용분도 같은 한도에서 빠진다. Anthropic 은 주간 한도를 토큰 수로 공개하지 않아 토큰으로 나눠 구할 수는 없다. 화면은 조회 시점의 어제까지만 보여 준다(`lib/token-usage.ts` 순수 + 테스트, 읽기는 `lib/token-usage-store.ts`).
- 날짜를 누르면 화면 오른쪽에서 상세 서랍(`components/SideDrawer.tsx`)이 나온다. 할 일 달력과 토큰 달력이 같은 서랍을 쓴다. `fixed` 로 본문 위를 덮어 뒤의 배치는 움직이지 않고, 폭은 화면의 50% 로 시작해 왼쪽 가장자리를 끌어 바꾼다. 고른 폭은 화면 대비 비율로 브라우저 `localStorage`(`argo:drawer-ratio`)에만 기억한다. 폰처럼 좁으면 최소 360px(화면보다 넓어지지 않게)를 지킨다. 바깥을 누르거나 `Escape` 로 닫힌다. 폭은 끌어 정하는 데이터라 인라인 스타일이다.
- 할 일 달력 서랍의 차례는 날짜 → 사진 → 사진 메타데이터 → 버튼들 → `이날 완료한 할 일` → `이날 집중 기록` 이다. 사진도 완료도 없는 날에도 같은 자리에 같은 문구가 나온다 — 자리가 고정이라 눈이 헤매지 않는다.
- 사진은 기록 폴더의 `photos/YYYY-MM/YYYY-MM-DD-HHMMSS.jpg` 와 같은 이름의 `.json` 사이드카를 읽어 그린다. 사진은 달력 칸에서도 상세 서랍에서도 원본 비율과 상관없이 1:1 로 잘라 보여준다 — 세로 사진이 서랍을 길게 늘이지 않게 하려는 것이다. 상세 서랍의 회전 버튼은 JPEG 을 다시 굽지 않고 각도만 사이드카 `rotate`(0·90·180·270)에 적고, 화면이 CSS 로 얹는다 — 폰을 눕혀 찍어 EXIF `Orientation` 자체가 틀렸을 때 손으로 고치는 용도다. 자리가 정사각형이라 90도씩 돌려도 판이 흔들리지 않는다.
- 사진 업로드는 macOS 내장 `sips` 로 JPEG(긴 변 2000px)로 바꿔 저장한다. 이미 2000px 보다 작은 사진은 그대로 두고 키우지 않는다. 원본은 남기지 않는다. 아이폰 HEIC 를 의존성 없이 다루려는 선택이라 이 기능은 macOS 에서만 돈다.
- 촬영 시각·좌표는 `exifr` 로 읽고, 좌표는 업로드 때 Nominatim 을 한 번 불러 지명으로 바꿔 사이드카에 캐시한다. 화면은 사이드카만 읽는다. EXIF 가 없으면 `정보 없음` 으로 그린다.
- 업로드 API(`POST /api/photos`)는 여러 장을 한 번에 받아 사진마다 개별로 성공·실패를 가른다. 응답은 항상 `{photos, failed}` 모양이고, 한 장이라도 성공하면 200(부분 성공 포함)이다. 한 장도 못 건지면 422, 날짜 형식이 잘못됐거나 파일이 없거나 한 번에 20장을 넘기거나 전체 용량이 100MB 를 넘으면 400 이다.
- 마크다운은 기록 폴더(웹 밖)에 있어 Next 의 HMR 이 감시하지 않는다. 그래서 `DailyNoteWatcher` 가 `/api/daily-note/version`(오늘 노트와 `todo.md` 의 mtime)을 3초마다 확인해 값이 바뀌면 `router.refresh()` 한다 — 옵시디언·Argo 앱에서 노트를 고치면 핸드폰 화면이 손대지 않아도 따라온다. 탭이 백그라운드였다 돌아올 때도 한 번 확인한다.
- 할 일 카드(오늘 할 일·완료 할 일·달력 상세·전체 할 일·터미널 현황판 칸)의 제목 오른쪽 끝에 이름 복사 버튼(`components/CopyTitleButton.tsx`, `Copy` 아이콘)이 붙는다. `(+N)`·window·pane 태그를 뺀 순수 이름만 복사하고, 복사되면 1.5초 동안 체크 아이콘으로 바뀐다(토스트 없음). 하위 할 일과 할 일 없이 창만 놓인 현황판 칸에는 달지 않는다. 카드가 끌 수 있는 면이라 버튼 자체는 끌리지 않게 막았다.
- 아이콘은 lucide-react. 토스페이스(이모지 폰트)는 아직 붙이지 않았다 — 필요해지면 키트의 `TossFaceFontMac.ttf` 를 서브셋해 추가한다.
