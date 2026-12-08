# Voto 기록 폴더

이 폴더는 Voto 의 기록 폴더다. 할 일·상위 항목·데일리 노트가 마크다운으로 들어 있다.

- 할 일을 추가·완료·취소하거나 데일리 노트를 다룰 때는 `voto-notes` 스킬의 규격을 따른다.
- 하루를 시작할 때는 `/voto:start-today` 를 돌린다.
- 규격 원문: https://github.com/winter-blanket/voto/blob/main/claude-plugin/skills/voto-notes/SKILL.md

| 경로 | 내용 |
| -- | -- |
| `para/todo.md` | 전체 할 일. `# 소속` → `### [프로젝트](파일)` → `- [ ] 할 일` |
| `para/project/<소속>/<프로젝트>.md` | 상위 항목(프로젝트) 문서 |
| `para/archive/archived-todo.md` | 완료·취소한 할 일 |
| `daily/YYYY-MM/YYYY-MM-DD.md` | 데일리 노트 |
| `photos/YYYY-MM/` | 웹에서 올린 사진 |
| `token-usage.json` | 날짜별 Claude Code 토큰·비용 (`start-today` 가 채운다) |

## 이 폴더만의 메모

(소속 이름, 자주 쓰는 프로젝트 등 이 컴퓨터의 기록에만 해당하는 규칙을 여기에 적는다.)
