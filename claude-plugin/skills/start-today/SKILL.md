---
name: start-today
description: 하루를 시작하는 Voto 루틴. 오늘 데일리 노트를 만들고, 가장 최근 노트의 미완 할 일을 올리고, 설정의 매일 반복 할 일을 추가하고, 밀린 날의 Claude Code 토큰·비용을 계산하고, Voto 웹 dev 서버(와 설정돼 있으면 ngrok 터널)를 띄운다.
disable-model-invocation: true
user-invocable: true
allowed-tools: Read Edit Write Glob Grep Bash Agent AskUserQuestion
---

# 하루 시작 루틴

아래 단계를 순서대로 진행한다.

0. 설정과 기록 폴더 확인
1. 오늘 데일리 노트 생성
2. 가장 최근 노트의 미완 할 일 올리기
3. 설정의 매일 반복 할 일 추가
4. 아직 계산하지 않은 날의 Claude Code 토큰·비용 계산
5. Voto 웹 dev 서버(와 ngrok 터널) 띄우고 주소 알리기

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
PY
```

- 아래에서 `<vault>` 는 이 `vault` 경로다.
- `<voto>` 는 Voto 저장소 루트다. 이 스킬 폴더(`<voto>/claude-plugin/skills/start-today/`)에서 세 단계 위다. 스킬 폴더가 심볼릭 링크로 설치돼 있으면 실제 경로로 풀어서(`realpath`) 잡는다.
- 설정 파일이나 기록 폴더가 없으면 루틴을 멈추고 사용자에게 알린다. 새로 만들려면 `<voto>/bin/voto init <폴더>` 를 쓴다.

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

## Step 5: Voto 웹 dev 서버와 ngrok 터널 띄우고 주소 알리기

띄우는 앱은 `<voto>/web/` 이다. 포트는 설정의 `web.port`(기본 5001 — 5000 은 macOS AirPlay 리시버가 잡고 있다).

설정에 `web.ngrokDomain` 이 있으면 ngrok 로도 연다. 폰에서 볼 때 LAN IP 대신 이 주소를 안내한다 — 공유기 무선 격리(AP isolation)에 걸리면 같은 Wi-Fi 에서도 폰이 맥에 직접 못 붙고, IP 는 DHCP 로 바뀐다. 고정 도메인은 주소가 늘 같고 HTTPS 다. `ngrokDomain` 이 `null` 이면 터널 관련 단계는 모두 건너뛴다.

### 5-1. 이미 떠 있는지 먼저 본다

```bash
lsof -nP -iTCP:<port> -sTCP:LISTEN
curl -s -m 5 http://127.0.0.1:4040/api/tunnels
```

- 포트가 떠 있으면 dev 서버는 다시 띄우지 않는다. 단 그게 `<voto>/web/` 이 맞는지 `ps -o command -p <PID>` 와 `lsof -a -p <PID> -d cwd` 로 한 번 본다. 다른 폴더(옛 위치 등)면 사용자에게 알리고 내려도 되는지 묻는다.
- 터널이 이 포트로 이미 붙어 있으면 그대로 쓰고 주소만 알린다.
- 터널이 다른 포트(다른 프로젝트)로 떠 있으면 내리지 말고 사용자에게 그 사실을 알린 뒤 확인을 받는다. ngrok 무료 플랜은 에이전트가 하나뿐이라 뺏으면 그쪽 작업이 끊긴다.

### 5-2. 세션을 분리해서 띄운다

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

### 5-3. 확인

dev 로그에 `Ready in` 이 찍히면 `curl -s -m 30 -o /dev/null -w "%{http_code}\n" http://localhost:<port>/` 로 200 을 본다. 터널을 띄웠으면 터널도 확인한다.

```bash
curl -s -m 5 http://127.0.0.1:4040/api/tunnels
curl -s -m 30 -o /dev/null -w "%{http_code}\n" \
  -H "ngrok-skip-browser-warning: 1" \
  https://<ngrokDomain>/
```

`ngrok-skip-browser-warning` 헤더 없이 curl 하면 무료 플랜 경고 페이지가 200 으로 와서 앱이 뜬 줄 착각한다. 폰 브라우저로 처음 열 때도 이 경고 페이지가 한 번 뜨는데, Visit Site 를 누르면 넘어간다.

### 5-4. 알릴 내용

- 맥: `http://localhost:<port>`
- 핸드폰: `https://<ngrokDomain>` (터널을 띄웠을 때만)
- 터널 검사: `http://localhost:4040` (터널을 띄웠을 때만)
- 내릴 때: `lsof -ti:<port> | xargs kill` 과 `pkill -f "ngrok http"`
- Step 4 의 날짜별 토큰 비용 한 줄
