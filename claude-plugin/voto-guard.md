# voto-guard

한 번 켜면 사용자가 끄라고 하기 전까지 늘 떠 있어야 하는 서버는 Voto 웹(`<voto>/web`, 기본 5001 포트) 하나다. 그런데 다른 세션의 서브에이전트가 제 테스트 서버를 치우려고 `pkill -f next-server` 처럼 이름으로 쓸어 담아 끄면 Voto 까지 같이 죽는다 — 2026-10-29 하루에만 세 번 그렇게 꺼졌다. 이 mod 는 그걸 명령이 실행되기 전에 막는다.

## 무엇을 막나

`Bash` 도구 호출을 가로채 두 관문을 세운다. 둘 다 `deny` 라 Claude 가 우회할 수 없다.

| 관문 | 검사 | 통과 못 하면 |
| --- | --- | --- |
| ① 끄기 | 명령이 Voto 프로세스를 끄는가 | 실행하지 않고 "내 포트만 골라 끄라"고 돌려보낸다 |
| ② 포트 | `<voto>/web` 이 아닌 폴더에서 5001 포트로 서버를 띄우는가 | 실행하지 않고 다른 포트를 쓰라고 돌려보낸다 |

다른 프로젝트에 거는 제약은 이 둘뿐이다. 다른 포트의 서버를 띄우고 끄는 일은 그대로 된다.

### ① 끄기 관문

Voto 가 떠 있을 때만 돈다. Voto 프로세스는 5001 을 듣는 프로세스와, 그 위로 이어진 node·npm·next 부모, 그 아래 자식 전부다.

- `pkill` — 같은 인수(시그널만 빼고)로 `pgrep` 을 돌려 실제로 걸리는 pid 가 Voto 에 있으면 막는다. `pkill -f next-server`·`pkill -f "next dev"` 는 막히고 `pkill -f "next dev -p 3123"` 은 통과한다.
- `killall` — 이름을 정확히 맞춰(`-m` 이면 정규식) 같은 방식으로 본다. `killall node` 는 막힌다.
- `kill <pid>` — 적힌 pid·프로세스 그룹이 Voto 면 막는다. `kill -1` 도 막는다.
- pid 가 실행 중에 정해지는 끄기(`lsof -ti:5001 | xargs kill`, `kill $(lsof -t -i :5001)`, `fuser -k 5001/tcp`, `npx kill-port 5001`) 는 명령에 5001 이 적혀 있으면 막는다. 다른 포트면 통과한다.

사용자가 끄라고 하면 2턴 동안 열린다 — `개발 서버 꺼줘`, `voto 내려`, `웹페이지 다시 띄워줘` 처럼 대상(voto·5001·개발 서버·웹·서버)과 동사(꺼·내려·종료·중지·재시작·다시 띄워·stop·kill)가 한 줄에 같이 있으면 된다. `/voto-stop-ok` 로 직접 열 수도 있다(`/voto-stop-ok 3` 처럼 턴 수 지정). 이 허용은 그 말을 들은 세션에만 걸린다.

### ② 포트 관문

Voto 가 떠 있든 아니든 지킨다 — 다른 서버가 먼저 5001 을 차지하면 Voto 가 못 뜬다.

- 서버 명령(`next`·`vite`·`npm`·`npx`·`node`·`python -m http.server` …)에 `-p 5001`, `--port=5001`, `PORT=5001`, `:5001` 이 붙으면 막는다.
- `npm run dev`·`pnpm dev` 처럼 포트가 package.json 스크립트 안에 숨은 경우는 실행 폴더의 package.json 을 읽어 그 스크립트에 5001 이 있으면 막는다. Voto 웹 사본(워크트리 등)의 `npm run dev` 는 설정에서 같은 포트를 읽으니 여기에 걸린다 — `npm run dev -- -p 3107` 처럼 포트를 따로 넘기면 통과한다.

## 설정

`/plugin` 에서 바꾼다.

| 키 | 기본값 | 뜻 |
| --- | --- | --- |
| `port` | (비움) | Voto 전용 포트. 비우면 `~/.config/voto/config.json` 의 `web.port`, 그것도 없으면 `5001` |
| `votoDir` | (비움) | 이 포트로 서버를 띄워도 되는 유일한 폴더. 비우면 이 플러그인이 놓인 voto 저장소의 `web/` |
| `turnBudget` | `2` | 끄라는 말을 들은 뒤 끄기를 허용하는 턴 수 |

## 한계

- 명령줄을 셸처럼 다 읽지 않는다. 스크립트 파일 안에서 끄거나(`bash cleanup.sh`) Bash 도구 밖에서 끄면 못 막는다.
- ngrok 터널은 지키지 않는다. 무료 플랜의 고정 도메인을 다른 프로젝트와 돌려쓰는 경우가 많기 때문이다.

## 확인

```bash
node claude-plugin/tests/logic.test.mjs
claude plugin validate claude-plugin
```
