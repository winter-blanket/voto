import { readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import { type PaneSlot } from "./pane-slot";
import { rewritePaneTags, type PaneTagEdit } from "./pane-tags.ts";
import { parseFocusSection, type FocusSession } from "./focus-log.ts";
import { vaultPaths } from "./voto-config.ts";

/*
 * 데일리 노트(`<vault>/daily/YYYY-MM/YYYY-MM-DD.md`)의 `# 오늘 할 일` 을 읽어온다.
 * 마크다운이 원본(SSOT)이다 — 문서 규격은 claude-plugin/skills/voto-notes/SKILL.md 참고. 웹이 노트를 고치는 일은 하나뿐이다:
 * 터미널 진행 현황판에서 카드를 옮길 때 할 일의 window·pane 태그 `(#W paneP)` 를 바꿔 쓴다
 * (editPaneTags). 그 밖의 내용은 읽기만 한다.
 *
 * 노트 형태:
 *   # 오늘 할 일
 *   ### [[프로젝트 이름]]
 *   - [ ] (+2) (#1 pane2) 할 일 제목
 *     - [x] 하위 할 일
 */
export type TodoState = "open" | "done" | "cancelled";

export type { PaneSlot };

export type Todo = {
  title: string;
  state: TodoState;
  /** 데일리 노트에 unchecked 로 넘어온 누적 횟수. 0 이면 표시하지 않는다. */
  postponed: number;
  /** Voto 앱에 올려둔 자리. 비어 있으면 어느 pane 에도 올라가 있지 않다. */
  panes: PaneSlot[];
  children: Todo[];
  /** 데일리 노트에서의 줄 번호(0부터). 태그를 바꿔 쓸 때 어느 줄인지 짚는 데 쓴다. */
  line?: number;
};

export type ProjectGroup = {
  project: string;
  todos: Todo[];
};

export type DayRecord = {
  /** YYYY-MM-DD */
  date: string;
  /** 그날 완료한 할 일 — 완료한 순서. */
  done: Todo[];
  /** 그날 집중·휴식 구간 — `# 오늘 집중` 표 순서(시간순). */
  focus: FocusSession[];
};

export type DailyTodos = {
  /** 아직 남은 할 일 — 프로젝트별로 묶는다. */
  groups: ProjectGroup[];
  /** 끝난 할 일(완료·취소) — 완료한 순서대로 늘어놓는다. */
  finished: Todo[];
};

/** 데일리 노트 폴더 — 설정 파일의 기록 폴더(vault) 아래 `daily/`. 설정을 고치면 다음 요청부터 따라온다. */
const dailyDir = () => vaultPaths().dailyDir;

/**
 * 하루가 시작하는 시(0~23). 05:00 이전은 전날로 친다 — 맥 앱(mac-app 의 LogicalDay.startHour)과
 * `오늘 일기` 표의 첫 행(AM 05:00)에 맞춘다. 둘이 어긋나면 자정~새벽 5시에 맥 앱은 어제 노트를,
 * 웹은 아직 없는 오늘 노트를 봐서 할 일이 웹에서 사라진다.
 */
export const DAY_START_HOUR = 5;

/** 논리적 '오늘'을 대표하는 시각 — 날짜(노트 파일 고르기) 용도로만 쓴다. */
export function logicalToday(now: Date = new Date()): Date {
  return new Date(now.getTime() - DAY_START_HOUR * 3600 * 1000);
}

export function formatDate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const MARKERS: Record<string, TodoState> = { " ": "open", x: "done", "-": "cancelled" };

/**
 * `### 상 | P | [[프로젝트]]` 같은 레거시 접두사를 걷어내고 프로젝트 이름만 남긴다.
 * 위키링크가 없으면 heading 텍스트를 그대로 쓴다.
 */
function projectName(heading: string): string {
  const link = heading.match(/\[\[([^\]]+)\]\]/);
  if (link) return link[1].trim();
  return heading.split("|").pop()!.trim();
}

/** 제목 앞의 미룸 카운트 `(+N)` 와 window·pane 태그 `(#1 pane2)`·`(pane 2)` 를 떼어낸다. */
const PANE_TAG = /^\((?:#(\d+)\s+)?pane\s*(\d+)\)\s*/;

function parseTitle(raw: string): { title: string; postponed: number; panes: PaneSlot[] } {
  const postponed = Number(raw.match(/^\(\+(\d+)\)/)?.[1] ?? 0);
  let rest = raw.replace(/^\(\+\d+\)\s*/, "").trim();

  // 한 할 일이 여러 자리에 올라가 있으면 태그가 연달아 붙는다: `(#1 pane1)(#2 pane3)`.
  const panes: PaneSlot[] = [];
  for (let tag = rest.match(PANE_TAG); tag; tag = rest.match(PANE_TAG)) {
    panes.push({ window: Number(tag[1] ?? 1), pane: Number(tag[2]) });
    rest = rest.slice(tag[0].length);
  }

  return { title: rest.trim(), postponed, panes };
}

/** `# 오늘 할 일` 섹션만 잘라낸다 (다음 `# ` 제목 전까지). offset 은 섹션 첫 줄의 노트 안 줄 번호다. */
function todoSection(markdown: string): { lines: string[]; offset: number } {
  const lines = markdown.split("\n");
  const start = lines.findIndex((l) => l.trim() === "# 오늘 할 일");
  if (start === -1) return { lines: [], offset: 0 };

  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^# /.test(l));
  return { lines: end === -1 ? rest : rest.slice(0, end), offset: start + 1 };
}

/**
 * `  - [ ] (+2) (#1 pane2) 제목` 한 줄을 할 일로 읽는다. 할 일 줄이 아니면 null.
 * 들여쓰기 칸 수를 함께 돌려주므로 쓰는 쪽이 하위 할 일 여부를 판단한다.
 * 데일리 노트와 `para/todo.md`(todo-file.ts)가 같은 줄 규격을 쓰므로 여기서 한 번만 해석한다.
 */
export function parseTodoItem(line: string): { indent: number; todo: Todo } | null {
  const item = line.match(/^(\s*)- \[([ x\-])\]\s*(.*)$/);
  if (!item) return null;

  const [, indent, marker, raw] = item;
  const { title, postponed, panes } = parseTitle(raw);

  return {
    indent: indent.length,
    todo: { title, state: MARKERS[marker] ?? "open", postponed, panes, children: [] },
  };
}

function parseGroups({ lines, offset }: { lines: string[]; offset: number }): ProjectGroup[] {
  const groups: ProjectGroup[] = [];
  let current: ProjectGroup | null = null;
  let lastTop: Todo | null = null;

  for (const [i, line] of lines.entries()) {
    const heading = line.match(/^###\s+(.*)$/);
    if (heading) {
      current = { project: projectName(heading[1]), todos: [] };
      groups.push(current);
      lastTop = null;
      continue;
    }

    const item = parseTodoItem(line);
    if (!item || !current) continue;
    item.todo.line = offset + i;

    // 들여쓰기가 있으면 바로 위 상위 할 일의 하위 할 일이다.
    if (item.indent > 0 && lastTop) {
      lastTop.children.push(item.todo);
    } else {
      current.todos.push(item.todo);
      lastTop = item.todo;
    }
  }

  // 제목만 있고 할 일이 없는 그룹은 보여줄 게 없다.
  return groups.filter((g) => g.todos.length > 0);
}

/**
 * `# 오늘 일기` 표에서 완료 순서를 뽑는다.
 * 표는 AM 05:00 부터 시간 순으로 늘어서 있고, 할 일을 완료하면 그 시각 행의 `할 일` 칸에 이름이 적힌다
 * (한 칸에 여러 개면 `<br>` 로 이어 붙는다 — claude-plugin/skills/voto-notes/SKILL.md §5.3).
 * 그래서 표를 위에서부터 읽은 순서가 곧 완료한 순서다.
 */
function finishOrder(markdown: string): Map<string, number> {
  const lines = markdown.split("\n");
  const start = lines.findIndex((l) => l.trim() === "# 오늘 일기");
  const order = new Map<string, number>();
  if (start === -1) return order;

  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^# /.test(l));
  const section = end === -1 ? rest : rest.slice(0, end);

  for (const line of section) {
    if (!line.trim().startsWith("|")) continue;

    const cells = line.split("|").map((c) => c.trim());
    // | 시간 | 기록 | 할 일 | → 앞뒤 빈 칸 포함 5칸. 헤더·구분선은 걸러낸다.
    const cell = cells[3];
    if (!cell || cell === "할 일" || /^-+$/.test(cell)) continue;

    for (const name of cell.split(/<br\s*\/?>/i)) {
      const title = name.trim();
      if (title && !order.has(title)) order.set(title, order.size);
    }
  }

  return order;
}

/** 끝난 할 일을 그룹에서 덜어내 완료 순서대로 모은다. */
function splitFinished(groups: ProjectGroup[], order: Map<string, number>): DailyTodos {
  const finished: Todo[] = [];

  for (const group of groups) {
    group.todos = group.todos.filter((todo) => {
      if (todo.state === "open") return true;
      finished.push(todo);
      return false;
    });
  }

  // 일기 표에 없는 할 일(수동으로 체크만 한 경우)은 순서를 모르니 뒤에 둔다.
  const rank = (todo: Todo) => order.get(todo.title) ?? Number.MAX_SAFE_INTEGER;
  finished.sort((a, b) => rank(a) - rank(b));

  return { groups: groups.filter((g) => g.todos.length > 0), finished };
}

/**
 * window·pane 태그가 붙은 남은 할 일을 프로젝트 그룹에서 덜어낸다. 그 할 일은 화면 맨 위 터미널
 * 진행 현황판의 칸에 카드로 올라가 있으므로(readBoardTodos), 오늘 할 일에는 아직 어느 pane 에도
 * 올리지 않은 할 일만 남는다. 끝난 할 일은 태그가 있어도 splitFinished 가 이미 완료로 보냈다.
 */
function dropBoardTodos(groups: ProjectGroup[]): ProjectGroup[] {
  for (const group of groups) group.todos = group.todos.filter((todo) => todo.panes.length === 0);
  return groups.filter((g) => g.todos.length > 0);
}

/** 해당 날짜의 데일리 노트 경로. */
export function dailyNotePath(date: Date): string {
  const day = formatDate(date);
  return resolve(dailyDir(), day.slice(0, 7), `${day}.md`);
}

/**
 * 오늘 노트의 마지막 수정 시각. 화면이 이 값으로 변경을 감지해 새로고침한다.
 * 노트가 아직 없으면 mtime 은 0 이다(파일이 생기는 순간도 변경으로 잡힌다).
 */
export async function dailyNoteVersion(date: Date): Promise<{ date: string; mtime: number }> {
  try {
    const { mtimeMs } = await stat(dailyNotePath(date));
    return { date: formatDate(date), mtime: mtimeMs };
  } catch {
    return { date: formatDate(date), mtime: 0 };
  }
}

/**
 * 해당 날짜의 데일리 노트를 읽어 남은 할 일(프로젝트별)과 끝난 할 일(완료 순)을 돌려준다.
 * 노트가 없으면 둘 다 비어 있다.
 */
export async function readDailyTodos(date: Date): Promise<DailyTodos> {
  let markdown: string;
  try {
    markdown = await readFile(dailyNotePath(date), "utf8");
  } catch {
    return { groups: [], finished: [] };
  }

  const { groups, finished } = splitFinished(parseGroups(todoSection(markdown)), finishOrder(markdown));
  return { groups: dropBoardTodos(groups), finished };
}

/**
 * 터미널 진행 현황판에 올라갈 할 일 — window·pane 태그가 붙은 남은(상위) 할 일.
 * 하위 할 일의 태그는 보지 않는다. 노트가 없으면 빈 배열.
 */
export async function readBoardTodos(date: Date): Promise<Todo[]> {
  let markdown: string;
  try {
    markdown = await readFile(dailyNotePath(date), "utf8");
  } catch {
    return [];
  }
  return parseGroups(todoSection(markdown))
    .flatMap((g) => g.todos)
    .filter((todo) => todo.state === "open" && todo.panes.length > 0);
}

/**
 * 할 일들의 window·pane 태그를 바꿔 쓴다. 각 편집은 줄 번호와 제목을 함께 들고 온다 —
 * 그사이 노트가 바뀌어(Voto 앱·옵시디언) 줄이 밀렸으면 같은 제목의 남은 할 일을 다시 찾는다.
 * 못 찾은 편집은 건너뛴다. 반쯤 쓰인 노트를 Voto 앱이 읽는 일이 없게 임시 파일에 쓰고 바꿔 끼운다.
 */
export async function editPaneTags(date: Date, edits: PaneTagEdit[]): Promise<void> {
  if (edits.length === 0) return;
  const path = dailyNotePath(date);
  const lines = (await readFile(path, "utf8")).split("\n");
  const section = todoSection(lines.join("\n"));

  const locate = (edit: PaneTagEdit): number | null => {
    const at = parseTodoItem(lines[edit.line] ?? "");
    if (at && at.indent === 0 && at.todo.title === edit.title) return edit.line;
    const found = section.lines.findIndex((l) => {
      const item = parseTodoItem(l);
      return item?.indent === 0 && item.todo.state === "open" && item.todo.title === edit.title;
    });
    return found === -1 ? null : section.offset + found;
  };

  for (const edit of edits) {
    const index = locate(edit);
    if (index !== null) lines[index] = rewritePaneTags(lines[index], edit);
  }

  await writeFile(`${path}.tmp`, lines.join("\n"));
  await rename(`${path}.tmp`, path);
}

/**
 * 한 달치 기록을 읽는다 — 그 달 데일리 노트마다 완료한 할 일과 집중 기록을 날짜순으로 모은다.
 * 취소한 할 일(`[-]`)은 완료가 아니므로 세지 않는다. 노트가 없거나 둘 다 없는 날은 결과에 없다.
 *
 * @param month `YYYY-MM`
 */
export async function readMonthlyRecord(month: string): Promise<DayRecord[]> {
  let files: string[];
  try {
    files = await readdir(resolve(dailyDir(), month));
  } catch {
    return [];
  }

  const days = await Promise.all(
    files
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
      .sort()
      .map(async (file) => {
        const markdown = await readFile(resolve(dailyDir(), month, file), "utf8");
        const { finished } = splitFinished(parseGroups(todoSection(markdown)), finishOrder(markdown));
        return {
          date: file.replace(/\.md$/, ""),
          done: finished.filter((t) => t.state === "done"),
          focus: parseFocusSection(markdown),
        };
      }),
  );

  return days.filter((d) => d.done.length > 0 || d.focus.length > 0);
}
