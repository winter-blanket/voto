---
name: start-today
description: 하루를 시작하는 Voto 루틴. 오늘 데일리 노트를 만들고, 가장 최근 노트의 미완 할 일을 올리고, 설정의 매일 반복 할 일을 추가하고, 밀린 날의 Claude Code 토큰·비용을 계산하고, 설정돼 있으면 업무 캘린더의 이번 주 일정을 구글 캘린더에 맞춰 두고, Voto 웹 dev 서버(와 설정돼 있으면 ngrok 터널)와 설정의 다른 개발 서버들을 띄운다.
disable-model-invocation: true
user-invocable: true
argument-hint: "[모드 이름]"
allowed-tools: Read Edit Write Glob Grep Bash Agent AskUserQuestion ToolSearch
---

# 하루 시작 루틴

호출 인자: `$ARGUMENTS` (모드 이름. Step 0-1 참고)

아래 단계를 순서대로 진행한다. 모드가 건너뛰라고 한 단계는 하지 않는다.

0. 설정과 기록 폴더 확인
1. 오늘 데일리 노트 생성
2. 가장 최근 노트의 미완 할 일 올리기
3. 설정의 매일 반복 할 일 추가
4. 아직 계산하지 않은 날의 Claude Code 토큰·비용 계산
5. 이번 주 업무 캘린더 일정을 구글 캘린더에 맞추기 (설정 `calendarSync` 가 있을 때만)
6. Voto 웹 dev 서버(와 ngrok 터널) 띄우고 주소 알리기
7. 설정 `devServers` 의 다른 개발 서버 띄우기

할 일 문서 규격(라이프사이클, `(+N)`, `(#W paneP)` 태그, 그룹 정렬)은 `voto-notes` 스킬(`../voto-notes/SKILL.md`)을 따른다. 여기서는 이 루틴에만 해당하는 규칙을 적는다.

## Step 0: 설정과 기록 폴더 확인

설정 파일은 환경변수 `VOTO_CONFIG` 가 있으면 그 경로, 없으면 `~/.config/voto/config.json` 이다. 한 번에 읽어 둔다.

```bash
python3 - <<'PY'
import json, os
p = os.environ.get("VOTO_CONFIG") or os.path.expanduser("~/.config/voto/config.json")
c = json.load(open(p))
print("vault", os.path.expanduser(c["vault"]))
print("workspaces", c.get("workspaces", []))
print("dailyRecurring", json.dumps(c.get("dailyRecurring", []), ensure_ascii=False))
print("port", (c.get("web") or {}).get("port", 5001))
print("ngrokDomain", (c.get("web") or {}).get("ngrokDomain"))
print("calendarSync", json.dumps(c.get("calendarSync"), ensure_ascii=False))
print("devServers", json.dumps(c.get("devServers", []), ensure_ascii=False))
print("modes", json.dumps(c.get("modes"), ensure_ascii=False))
print("defaultMode", c.get("defaultMode"))
PY
```

- 아래에서 `<vault>` 는 이 `vault` 경로다.
- `<voto>` 는 Voto 저장소 루트다. 이 스킬 폴더(`<voto>/claude-plugin/skills/start-today/`)에서 세 단계 위다. 스킬 폴더가 심볼릭 링크로 설치돼 있으면 실제 경로로 풀어서(`realpath`) 잡는다.
- 설정 파일이나 기록 폴더가 없으면 루틴을 멈추고 사용자에게 알린다. 새로 만들려면 `<voto>/bin/voto init <폴더>` 를 쓴다.

### Step 0-1: 모드 정하기

설정 `modes` 는 모드 이름별로 건너뛸 단계를 적는다. 없거나 비어 있으면 모드 없이 모든 단계를 한다.

```json
"modes": {
  "개인": { "skip": ["calendar", "devServers"] },
  "업무": { "skip": [] }
},
"defaultMode": null
```

`skip` 에 쓸 수 있는 값:

| 값 | 건너뛰는 단계 |
| -- | -- |
| `recurring` | Step 3 매일 반복 할 일 |
| `tokens` | Step 4 토큰·비용 계산 |
| `calendar` | Step 5 캘린더 맞추기 |
| `web` | Step 6 Voto 웹 dev 서버·터널 |
| `devServers` | Step 7 다른 개발 서버 |

Step 0~2 는 루틴의 뼈대라 건너뛸 수 없다. 모르는 값은 무시하고 사용자에게 알린다.

모드는 이 순서로 정한다.

1. 호출 인자가 `modes` 의 이름과 같으면 그 모드다.
2. 인자가 없고 `defaultMode` 가 있으면 그 모드다.
3. 인자도 `defaultMode` 도 없으면 `AskUserQuestion` 으로 `modes` 의 이름 중 하나를 고르게 한다. 선택지 설명에 그 모드가 건너뛰는 단계를 적는다.
4. 인자가 `modes` 에 없는 이름이면 루틴을 시작하지 말고, 있는 모드 이름을 알려 준다.

정한 모드와 건너뛴 단계를 마지막 알릴 내용 첫 줄에 적는다 (예: `모드: 개인 — 캘린더·다른 개발 서버 건너뜀`).

## Step 1: 오늘 데일리 노트 생성

오늘 날짜를 확인하고 `<vault>/daily/{YYYY-MM}/{YYYY-MM-DD}.md` 를 만든다. 이미 있으면 건너뛴다. 월 폴더가 없으면 함께 만든다. 하루 경계는 새벽 5시다 — 새벽 0~5시에 돌리면 전날 날짜의 노트다.

### 템플릿

```markdown
# 오늘 할 일

# 오늘 일기

| 시간 | 기록 | 할 일 |
| -- | -- | -- |
| AM 05:00 | | |
| AM 06:00 | | |
| AM 07:00 | | |
| AM 08:00 | | |
| AM 09:00 | | |
| AM 10:00 | | |
| AM 11:00 | | |
| PM 12:00 | | |
| PM 01:00 | | |
| PM 02:00 | | |
| PM 03:00 | | |
| PM 04:00 | | |
| PM 05:00 | | |
| PM 06:00 | | |
| PM 07:00 | | |
| PM 08:00 | | |
| PM 09:00 | | |
| PM 10:00 | | |
| PM 11:00 | | |
| AM 12:00 | | |
| AM 01:00 | | |
| AM 02:00 | | |
| AM 03:00 | | |
| AM 04:00 | | |
```

`# 오늘 일기`는 새벽 5시(`AM 05:00`)부터 다음 날 새벽 4시(`AM 04:00`)까지 1시간 단위 24행이다. AM/PM 12시간제로 적고, `기록`·`할 일` 칸은 모두 비워 둔다.

## Step 2: 가장 최근 노트의 미완 할 일 올리기

노트는 매일 쓰이지 않는다. 어제가 아니라 오늘 이전 데일리 노트 중 날짜가 가장 큰 것 하나를 기준으로 삼는다. 이전 노트가 하나도 없으면(처음 쓰는 기록 폴더) 이 단계를 건너뛴다.

그 노트의 `# 오늘 할 일`에서 `- [ ]` 인 항목을 모두 오늘 노트로 옮긴다. `- [x]`(완료)와 `- [-]`(취소)는 옮기지 않는다.

- 상위 항목별 `### [[상위 항목]]` 그룹에 배치한다. 정렬은 `voto-notes` §5.1 (설정 `workspaces` 순서 → Favorite → 제목 가나다순).
- `(#W paneP)` 태그는 그대로 가져온다. 어제까지 손대던 일을 그 자리에서 이어 잡는 편이 낫다.
- 하위 할 일이 있으면 상위 할 일과 함께 옮긴다.
- 상위 항목 문서의 해당 할 일 아래에 `[[YYYY-MM-DD]]` 로그를 남긴다.

옮긴 뒤 `(+N)`을 다시 계산한다 (Step 2-1).

### Step 2-1: `(+N)` 미룸 카운트 재계산

`<vault>/para/todo.md`의 모든 미완료 할 일(`- [ ]`)에 대해, 오늘 이전 데일리 노트에서 unchecked로 등장한 횟수 N을 세어 이름 앞에 `(+N)`으로 적는다.

1. 기존 `(+N)` 접두사를 떼어 순수 이름을 얻는다.
2. `<vault>/daily/` 아래 오늘 이전 노트를 전부 훑는다. 비교할 때 과거 노트 쪽 이름에서도 `(+N)`과 pane 태그를 뗀다.
3. N이 1 이상일 때만 `(+N)`을 붙인다. 0이면 이름만 남긴다.

`(+N)`은 이름의 일부다. `todo.md`·데일리 노트·상위 항목 문서 세 곳에 똑같이 적용한다.

예: `- [ ] 랜딩 페이지 개발하기` → `- [ ] (+5) 랜딩 페이지 개발하기`

계산 기준이 데일리 노트의 현재 상태이므로, 노트에서 뺀 날짜는 다음 계산에 잡히지 않는다.

## Step 3: 매일 반복 할 일 추가

설정의 `dailyRecurring` 목록(`[{ "title", "project" }]`)을 오늘 할 일로 바로 추가한다. 사용자의 "오늘 할 일에 추가" 지시가 없어도 이 루틴이 그 지시를 대신한다. 목록이 비어 있으면 건너뛴다.

- `para/todo.md`·상위 항목 문서·오늘 데일리 노트 세 곳에 넣고, 상위 항목 문서의 그 할 일 아래에 `[[YYYY-MM-DD]]` 로그를 남긴다 (`voto-notes` §2.1·§2.2).
- `project` 는 상위 항목 문서의 제목이다. `para/project/*/` 에서 그 제목의 문서를 찾는다. 없으면 그 반복 할 일은 넣지 말고 사용자에게 알린다.
- 데일리 노트에서는 해당 `### [[상위 항목]]` 그룹에 넣는다. 그룹이 없으면 Step 2 정렬 규칙대로 새로 만든다.
- Step 2에서 이미 올라온 같은 이름의 할 일이 있으면 새로 추가하지 않는다. 같은 일이 두 줄 생기지 않게 한다 — 이때 `(+N)`은 Step 2-1이 매긴 대로 둔다.

## Step 4: Claude Code 토큰·비용 계산

웹 달력의 `토큰으로 보기` 가 읽는 `<vault>/token-usage.json` 을 채운다. 웹을 띄우기 전에 돌려야 어제 칸까지 차 있다.

```bash
python3 <voto>/web/scripts/token-usage.py
```

- 파일에 없는 날만 계산해 더한다. 다 차 있으면 `새로 계산할 날이 없어요.` 만 찍고 끝난다.
- 한번 적은 날은 다시 세지 않는다. Claude Code 가 오래된 대화 기록을 지우기 때문에(기본 30일) 나중에 다시 세면 값이 줄어든다. 루틴을 며칠 건너뛰어도 30일 안이면 밀린 날이 한 번에 채워진다.
- 읽는 Claude Code 설정 폴더는 설정의 `claudeConfigDirs` 다. 하루 경계는 새벽 5시다.
- 출력된 날짜별 금액을 알릴 내용에 한 줄로 덧붙인다.

## Step 5: 이번 주 업무 캘린더 일정을 구글 캘린더에 맞추기

설정 `calendarSync` 가 없거나 `null` 이면 이 단계를 건너뛴다. 방향은 업무 캘린더 → 구글 캘린더 한쪽뿐이다. 구글 쪽에서 고친 내용은 다음 실행 때 업무 캘린더 기준으로 덮인다.

매일 같은 주를 다시 맞추므로 **복사가 아니라 갱신**이다. 이미 옮긴 일정은 새로 만들지 않고, 바뀐 것만 고치고, 원본에서 사라진 것은 지운다.

```json
"calendarSync": {
  "connector": "업무 캘린더 커넥터 이름",
  "calendars": [{ "account": "계정 id", "calendar": "캘린더 id", "label": "내 캘린더" }],
  "googleCalendarId": "primary",
  "timezone": "Asia/Seoul",
  "excludeKeywords": ["연차", "반차", "시차", "휴가", "병가"]
}
```

- `connector`: 원본 일정을 읽는 MCP 커넥터 이름. 그 커넥터의 캘린더 목록 도구와 기간 일정 조회 도구를 쓴다.
- `calendars`: 옮길 원본 캘린더들. `account`·`calendar` 는 커넥터의 캘린더 목록 도구가 주는 값이다. 공유받은 캘린더도 넣을 수 있다.
- `googleCalendarId`: 넣을 구글 캘린더(기본 `primary`).
- `timezone`: 주 경계와 시각을 읽는 시간대(기본은 이 컴퓨터의 시간대).
- `excludeKeywords`: 제목에 이 말이 하나라도 들어간 원본 일정은 옮기지 않는다. 공유 캘린더에 올라오는 다른 사람의 휴가 일정을 거르는 용도다. 없으면 위 예시의 기본값을 쓰고, `[]` 이면 거르지 않는다.

두 커넥터의 도구는 지연 로딩일 수 있다. 스키마가 없으면 `ToolSearch` 로 먼저 불러온다. 어느 한쪽이 연결이 안 됐거나 인증이 만료됐으면 이 단계만 건너뛰고, `/mcp` 에서 그 커넥터를 다시 인증하라고 알린 뒤 다음 단계로 간다.

### 5-1. 범위

Step 1 의 오늘 날짜(새벽 5시 경계)가 속한 주의 월요일 00:00 부터 다음 주 월요일 00:00 직전까지다. `timezone` 기준이다.

### 5-2. 동기화 키

원본 일정마다 키를 하나 만든다.

```
<일정 id>                  단일 일정
<일정 id>#<recurrenceId>   반복 일정의 한 회차
```

키에 캘린더를 넣지 않는다. 같은 회의가 내 캘린더와 공유 캘린더에 함께 올라와 있으면 일정 id 가 같으므로, 키가 같은 원본은 하나로 보고 `calendars` 순서상 앞 캘린더의 것을 쓴다. 구글에는 한 번만 들어간다.

구글 일정을 만들 때 설명 맨 끝에 `voto-sync: <키>` 한 줄을 넣는다. 이 줄이 있는 구글 일정만 이 단계가 만든 것으로 보고, 이 줄이 없는 구글 일정은 읽기만 하고 절대 고치거나 지우지 않는다.

### 5-3. 읽기

1. 원본: `calendars` 의 캘린더마다 기간 일정 조회 도구로 범위를 읽는다. 반복 일정은 회차로 펼친 결과를 쓰고, 개수 제한에 잘리지 않게 전부 받는다. 결과가 잘렸다고(truncated) 나오면 삭제 판단(5-4 의 3번)은 하지 않는다 — 없어진 게 아니라 못 읽은 것일 수 있다.
   읽은 뒤 제목에 `excludeKeywords` 중 하나라도 들어간 일정(예: `김OO - 연차`, `오전 반차`, `시차출근`)을 뺀다. 대소문자·띄어쓰기는 무시하고 부분 일치로 본다. 뺀 일정은 아래 맞추기에서 원본에 없는 것으로 다루므로, 예전에 구글로 옮겨 둔 것이 있으면 5-4 의 3번에서 지워진다.
2. 구글: `googleCalendarId` 의 같은 범위 일정을 읽고, 설명에서 `voto-sync:` 줄을 찾아 키별로 묶는다.

### 5-4. 맞추기

원본 일정 하나를 구글 일정으로 옮길 때 쓰는 값:

| 구글 | 원본 |
| -- | -- |
| 제목 | 제목 |
| 시작·끝 | `start`, `start + duration`. 시간대는 늘 `timezone` 으로 명시한다(구글 캘린더 기본 시간대가 다를 수 있다). 시간 없는 일정(`showWithoutTime`)은 종일 일정 |
| 장소 | 장소 이름(있을 때) |
| 설명 | 원본 설명, 참석자 이름 목록(있을 때), 원본 링크(`webUrl`), 마지막 줄 `voto-sync: <키>` |

참석자는 구글 일정의 참석자로 넣지 않는다. 넣으면 구글이 그 사람들에게 초대 메일을 보낸다. 이름만 설명에 적는다.

1. **구글에 그 키가 없다** → 만든다. 만들기 전에 그 키 문자열로 구글 캘린더 전체를 한 번 검색한다. 범위 밖(다른 주)에서 나오면 원본이 이번 주로 옮겨온 것이므로 새로 만들지 말고 그 일정을 고친다.
2. **구글에 그 키가 있다** → 위 표의 값과 비교해 다를 때만 고친다. 같으면 그대로 둔다. 같은 키가 둘 이상이면 하나만 남기고 나머지를 지운다.
3. **구글에 `voto-sync:` 줄이 있는데 원본에 그 키가 없다** → 원본에서 지워졌거나 범위 밖으로 옮겨간 일정이다. 지운다. 범위 밖으로 옮겨간 일정은 그 주에 이 루틴이 돌 때 다시 만들어진다.

### 5-5. 알릴 내용

`캘린더: 추가 N · 수정 N · 삭제 N · 그대로 N · 제외 N` 한 줄. 제외는 `excludeKeywords` 로 거른 원본 일정 수다. 읽은 원본 캘린더 이름(`label`)도 함께 적어, 어느 캘린더를 보고 낸 숫자인지 드러나게 한다. 건너뛰었으면 그 이유(설정 없음, 커넥터 인증 필요, 원본 일부를 못 읽어 삭제는 보류 등).

## Step 6: Voto 웹 dev 서버와 ngrok 터널 띄우고 주소 알리기

띄우는 앱은 `<voto>/web/` 이다. 포트는 설정의 `web.port`(기본 5001 — 5000 은 macOS AirPlay 리시버가 잡고 있다).

설정에 `web.ngrokDomain` 이 있으면 ngrok 로도 연다. 폰에서 볼 때 LAN IP 대신 이 주소를 안내한다 — 공유기 무선 격리(AP isolation)에 걸리면 같은 Wi-Fi 에서도 폰이 맥에 직접 못 붙고, IP 는 DHCP 로 바뀐다. 고정 도메인은 주소가 늘 같고 HTTPS 다. `ngrokDomain` 이 `null` 이면 터널 관련 단계는 모두 건너뛴다.

### 6-1. 이미 떠 있는지 먼저 본다

```bash
lsof -nP -iTCP:<port> -sTCP:LISTEN
curl -s -m 5 http://127.0.0.1:4040/api/tunnels
```

- 포트가 떠 있으면 dev 서버는 다시 띄우지 않는다. 단 그게 `<voto>/web/` 이 맞는지 `ps -o command -p <PID>` 와 `lsof -a -p <PID> -d cwd` 로 한 번 본다. 다른 폴더(옛 위치 등)면 사용자에게 알리고 내려도 되는지 묻는다.
- 터널이 이 포트로 이미 붙어 있으면 그대로 쓰고 주소만 알린다.
- 터널이 다른 포트(다른 프로젝트)로 떠 있으면 내리지 말고 사용자에게 그 사실을 알린 뒤 확인을 받는다. ngrok 무료 플랜은 에이전트가 하나뿐이라 뺏으면 그쪽 작업이 끊긴다.

### 6-2. 세션을 분리해서 띄운다

백그라운드 작업으로 띄우면 턴이 끝날 때 프로세스 그룹째 정리되어 같이 내려간다. 새 세션으로 떼어내야 대화가 끝나도 살아남는다. macOS 에는 `setsid` 가 없으므로 Python 으로 띄운다. 로그는 이 세션의 스크래치패드 디렉토리에 쓴다.

```python
import subprocess

def spawn(cmd, log_path):
    log = open(log_path, "w")
    return subprocess.Popen(
        cmd,
        cwd="<voto>/web",
        stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
        start_new_session=True,
    ).pid

print("dev", spawn(["npm", "run", "dev"], "<스크래치패드>/voto-web-dev.log"))
print("tunnel", spawn(["npm", "run", "tunnel"], "<스크래치패드>/voto-web-tunnel.log"))  # ngrokDomain 이 있을 때만
```

`npm run dev`·`npm run tunnel` 은 포트와 도메인을 설정에서 읽는다. `node_modules` 가 없으면 먼저 `npm install` 한다.

### 6-3. 확인

dev 로그에 `Ready in` 이 찍히면 `curl -s -m 30 -o /dev/null -w "%{http_code}\n" http://localhost:<port>/` 로 200 을 본다. 터널을 띄웠으면 터널도 확인한다.

```bash
curl -s -m 5 http://127.0.0.1:4040/api/tunnels
curl -s -m 30 -o /dev/null -w "%{http_code}\n" \
  -H "ngrok-skip-browser-warning: 1" \
  https://<ngrokDomain>/
```

`ngrok-skip-browser-warning` 헤더 없이 curl 하면 무료 플랜 경고 페이지가 200 으로 와서 앱이 뜬 줄 착각한다. 폰 브라우저로 처음 열 때도 이 경고 페이지가 한 번 뜨는데, Visit Site 를 누르면 넘어간다.

### 6-4. 알릴 내용

- 모드와 건너뛴 단계 한 줄 (Step 0-1)
- 맥: `http://localhost:<port>`
- 핸드폰: `https://<ngrokDomain>` (터널을 띄웠을 때만)
- 터널 검사: `http://localhost:4040` (터널을 띄웠을 때만)
- 내릴 때: `lsof -ti:<port> | xargs kill` 과 `pkill -f "ngrok http"`
- Step 4 의 날짜별 토큰 비용 한 줄
- Step 5 의 캘린더 결과 한 줄
- Step 7 의 개발 서버 주소들

## Step 7: 다른 개발 서버 띄우기

설정 `devServers` 에 적힌 개발 서버를 함께 띄운다. 비어 있으면 건너뛴다.

```json
"devServers": [
  { "name": "사내 도구", "dir": "~/work/tools", "command": ["npm", "run", "dev"], "port": 5173 }
]
```

- `name`: 알릴 때 쓰는 이름
- `dir`: 띄울 폴더. `~/` 로 시작하면 홈 폴더 기준
- `command`: 그 폴더에서 실행할 명령(배열). 프로젝트 문서가 막아 둔 옵션(예: `--host`)은 붙이지 않는다
- `port`: 떠 있는지 확인하고 알릴 포트

서버마다 Step 6 과 같은 순서로 한다.

1. **떠 있는지 본다.** `lsof -nP -iTCP:<port> -sTCP:LISTEN` 으로 포트를 보고, 떠 있으면 `lsof -a -p <PID> -d cwd` 로 그 프로세스의 폴더가 `dir` 인지 확인한다. 맞으면 다시 띄우지 않는다. 다른 폴더의 프로세스가 포트를 잡고 있으면 내리지 말고 사용자에게 알린 뒤 묻는다.
2. **없으면 띄운다.** `dir` 이 없으면 그 서버만 건너뛰고 알린다. `node_modules` 가 없고 `package.json` 이 있으면 먼저 `npm install` 한다. 6-2 의 `spawn` 처럼 `start_new_session=True` 로 떼어 띄우고(`cwd` 는 `dir`), 로그는 스크래치패드의 `<name>-dev.log` 에 쓴다.
3. **확인한다.** `curl -s -m 30 -o /dev/null -w "%{http_code}\n" http://localhost:<port>/` 가 200 이면 뜬 것이다. 실패하면 로그 끝부분을 보여 준다.
4. **알린다.** `<name>: http://localhost:<port>` 와 내릴 때 쓸 `lsof -ti:<port> | xargs kill`.
