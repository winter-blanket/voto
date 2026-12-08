/*
 * 데일리 노트의 `# 오늘 집중` 표를 읽는다. Voto 맥 앱의 뽀모도로가 적는 표다 — 규격은 claude-plugin/skills/voto-notes/SKILL.md §5.4.
 *
 *   # 오늘 집중
 *   | 시간 | 구분 | 길이 | 할 일 |
 *   | -- | -- | -- | -- |
 *   | 10:00-10:50 | 집중 | 50분 | A<br>B<br>C |
 *   | 10:50-11:00 | 휴식 | 10분 |  |
 *   | 11:00- | 집중 |  | D |          ← 아직 도는 구간
 *
 * 파일을 읽지 않는 순수 함수만 둔다(테스트 focus-log.test.ts). 읽기는 daily-note.ts 가 한다.
 */
export type FocusKind = "focus" | "rest";

export type FocusSession = {
  kind: FocusKind;
  /** HH:mm */
  start: string;
  /** HH:mm. 아직 도는 구간이면 null. */
  end: string | null;
  /** 실제 경과 분. 아직 도는 구간이면 null. */
  minutes: number | null;
  /** 그 집중 동안 pane 에 올라와 있던 할 일. 휴식은 비어 있다. */
  todos: string[];
};

const KINDS: Record<string, FocusKind> = { 집중: "focus", 휴식: "rest" };

/** 칸 경계는 이스케이프되지 않은 `|` 뿐이다 — 할 일 제목의 `|` 는 `\|` 로 적힌다. */
function cells(line: string): string[] {
  return line
    .trim()
    .split(/(?<!\\)\|/)
    .slice(1, -1)
    .map((c) => c.trim().replace(/\\\|/g, "|"));
}

export function parseFocusSection(markdown: string): FocusSession[] {
  const lines = markdown.split("\n");
  const start = lines.findIndex((l) => l.trim() === "# 오늘 집중");
  if (start === -1) return [];

  const sessions: FocusSession[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^# /.test(line)) break;
    if (!line.trim().startsWith("|")) continue;

    const [range = "", kindLabel = "", length = "", todos = ""] = cells(line);
    const kind = KINDS[kindLabel];
    const m = range.match(/^(\d{2}:\d{2})-(\d{2}:\d{2})?$/);
    if (!kind || !m) continue;

    const minutes = m[2] ? Number(length.match(/^(\d+)분$/)?.[1] ?? NaN) : NaN;
    sessions.push({
      kind,
      start: m[1],
      end: m[2] ?? null,
      minutes: Number.isFinite(minutes) ? minutes : null,
      todos: todos
        .split(/<br\s*\/?>/i)
        .map((t) => t.trim())
        .filter(Boolean),
    });
  }
  return sessions;
}

/** 끝난 집중 구간의 분 합계. 도는 중인 구간과 휴식은 세지 않는다. */
export function totalFocusMinutes(sessions: FocusSession[]): number {
  return sessions.reduce((sum, s) => sum + (s.kind === "focus" ? (s.minutes ?? 0) : 0), 0);
}

/** 분 → `3.5시간`. 소수 첫째 자리까지, `.0` 은 뗀다. 0 이면 빈 문자열. */
export function formatFocusHours(minutes: number): string {
  if (minutes <= 0) return "";
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours === 0 ? 0.1 : hours}시간`;
}
