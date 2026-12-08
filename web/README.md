# Voto 웹

마크다운으로 적은 할 일·데일리 노트를 브라우저에서 보는 Voto 의 웹 화면입니다. 같은 기록 폴더를 맥 앱·Claude Code 플러그인과 함께 씁니다.

- 오늘 남은 할 일, 그 달의 달력(완료 수·사진·집중 시간·Claude Code 토큰), 오늘 완료한 할 일
- 넓은 화면에서는 `para/todo.md` 의 전체 할 일을 소속별 탭으로
- 맨 위에 Claude Code 창의 진행 상태를 window·pane 판으로 보여 주는 터미널 현황판
- 달력 날짜에 사진 올리기(macOS 의 `sips` 로 변환하므로 macOS 전용)

기록 규격은 저장소 루트의 `claude-plugin/skills/voto-notes/SKILL.md` 를 따릅니다.

## 설정

컴퓨터마다 설정 파일 하나를 둡니다. 위치는 환경변수 `VOTO_CONFIG`, 없으면 `~/.config/voto/config.json` 입니다.

```json
{
  "vault": "~/Documents/voto-data",
  "workspaces": ["개인", "회사"],
  "web": { "port": 5001, "ngrokDomain": null },
  "claudeConfigDirs": ["~/.claude"]
}
```

| 키 | 뜻 | 기본값 |
| --- | --- | --- |
| `vault` | 기록 폴더 (필수). `~/` 로 시작할 수 있습니다 | — |
| `workspaces` | 전체 할 일의 소속 탭 순서. 여기 없는 소속은 뒤에 가나다순 | `[]` |
| `web.port` | `npm run dev`·`npm start` 포트 | `5001` |
| `web.ngrokDomain` | `npm run tunnel` 이 쓰는 ngrok 고정 도메인 | `null` |
| `claudeConfigDirs` | 터미널 현황판·토큰 집계가 읽는 Claude Code 설정 폴더들 | `["~/.claude"]` |

기록 폴더 구조:

```
<vault>/
  daily/YYYY-MM/YYYY-MM-DD.md
  para/todo.md
  para/project/<소속>/*.md
  para/archive/
  photos/YYYY-MM/
  token-usage.json
```

설정이 없거나 기록 폴더를 찾지 못하면 화면에 설정 안내가 나옵니다. 설정을 고친 뒤 새로고침하면 바로 반영됩니다.

## 실행

```bash
npm install
npm run dev              # 설정의 web.port 로 개발 서버
npm run dev -- -p 3107   # 포트를 직접 지정
npm run tunnel           # 설정의 web.ngrokDomain 으로 밖에서 열기 (ngrok 필요)
npm test                 # 단위 테스트
```

## 토큰 기록

`python3 scripts/token-usage.py` 가 `claudeConfigDirs` 의 대화 기록을 읽어 `<vault>/token-usage.json` 에 날짜별 토큰과 API 환산 비용을 채웁니다. 이미 적은 날은 다시 세지 않고, 처음 돌릴 때는 어제로부터 30일 전부터 셉니다.

주간 한도 사용률까지 보려면 Claude Code 의 `statusLine.command` 를 `node <이 폴더>/scripts/rate-limit-tap.mjs [원래 상태 줄 명령]` 으로 바꿉니다. 래퍼가 `rate-limit-log.jsonl` 을 쌓고, 상태 줄은 원래대로 그려집니다.
