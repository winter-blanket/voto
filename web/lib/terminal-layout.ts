import type { PaneSlot } from "./pane-slot";
import type { PaneTagEdit } from "./pane-tags.ts";
import type { TerminalSession } from "./terminal-sessions.ts";

/*
 * 터미널 진행 현황판 — 터미널(Warp)과 같은 모양의 window·pane 판과, 칸마다 올라간 카드.
 *
 * 칸에는 두 가지가 놓인다.
 *   - 할 일: 데일리 노트의 window·pane 태그 `(#W paneP)` 가 그 칸을 가리키는 남은 할 일.
 *     한 칸에 여러 개를 올릴 수 있고, 할 일 하나가 카드 하나다.
 *     태그가 원본이라 Voto 앱·옵시디언에서 태그를 고쳐도, 사용자가 "window 1 pane 2 에 올려" 라고
 *     해서 Claude 가 태그를 붙여도 판이 그대로 따라온다.
 *   - 창: 그 칸에 끌어다 놓은 Claude Code 대화창(sessionId). 어느 창이 터미널의 어느 pane 인지는
 *     밖에서 읽을 길이 없어 사용자가 직접 놓는다. 이 짝은 배치 파일(terminal-layout-store.ts)에 둔다.
 * 카드 제목은 할 일 이름이고, 그 칸에 창이 있으면 칸의 카드 모두가 그 창의 진행 상태 색을 띤다.
 * 할 일 없이 창만 놓인 칸은 창 이름을 제목으로 단 카드 하나다.
 *
 * 어느 칸에도 놓이지 않은 창은 모두 '숨긴 창'이다 — 창을 새로 열면 무슨 할 일인지 아직 모르니
 * 숨긴 채 두고, 사용자가 필요할 때 칸으로 꺼낸다. 아직 어느 칸에도 올리지 않은 할 일은 판이 아니라
 * 오늘 할 일 목록에 남는다.
 *
 * 태그가 가리키는 window 가 판에 없으면 저절로 만들고, pane 개수는 태그가 가리키는 가장 큰
 * pane 번호까지만 늘린다 — 판은 되도록 작게 둔다.
 *
 * window 는 번호로 부른다. 태그의 `#W` 와 같은 번호다. 순수 로직만 둔다.
 */

export const MAX_PANES = 4;

export type BoardWindow = {
  number: number;
  /** 보이는 pane 개수(1~4). */
  panes: number;
  /** pane 1~4 에 놓인 창의 sessionId. 길이는 항상 MAX_PANES. */
  slots: (string | null)[];
};

export type TerminalLayout = { windows: BoardWindow[] };

/** 판이 다루는 할 일 — 태그가 붙은 남은 할 일. */
export type BoardTodo = { line: number; title: string; panes: PaneSlot[] };

export type BoardCell = { pane: number; todos: BoardTodo[]; session: TerminalSession | null };
export type Board = {
  windows: { number: number; panes: number; cells: BoardCell[] }[];
  /** 어느 칸에도 놓이지 않은 창. */
  hidden: TerminalSession[];
};

/**
 * 끌어 온 카드 — 판의 칸, 숨긴 창, 오늘 할 일 목록의 할 일.
 * 칸의 카드는 할 일 카드면 `todo` 를 들고, 할 일 없이 창만 놓인 카드면 비운다.
 */
export type CardSource =
  | { kind: "cell"; window: number; pane: number; todo?: { line: number; title: string } }
  | { kind: "session"; id: string }
  | { kind: "todo"; line: number; title: string };

/** 카드를 놓는 자리 — 판의 칸, 숨기기, 오늘 할 일 목록. */
export type CardTarget = { kind: "cell"; window: number; pane: number } | { kind: "hidden" } | { kind: "list" };

export type Plan = { layout: TerminalLayout; edits: PaneTagEdit[] };

export const EMPTY_LAYOUT: TerminalLayout = { windows: [] };

const emptySlots = () => Array<string | null>(MAX_PANES).fill(null);
const clampPanes = (n: number) => Math.min(MAX_PANES, Math.max(1, Math.floor(n) || 1));
const byNumber = (a: BoardWindow, b: BoardWindow) => a.number - b.number;

/**
 * 저장 파일을 맞춰 읽는다. 깨졌거나 모양이 달라도 화면이 서야 한다.
 * 번호 없이 id 로만 window 를 두던 옛 파일은 놓인 순서대로 1, 2, … 번을 매긴다.
 */
export function normalizeLayout(raw: unknown): TerminalLayout {
  const windows = (raw as { windows?: unknown })?.windows;
  if (!Array.isArray(windows)) return EMPTY_LAYOUT;

  const seen = new Set<number>();
  const result: BoardWindow[] = [];
  windows.forEach((w, i) => {
    if (!w || typeof w !== "object") return;
    const number = Number.isInteger(w.number) && w.number > 0 ? w.number : i + 1;
    if (seen.has(number)) return;
    seen.add(number);
    const panes = clampPanes(Number(w.panes));
    const given: unknown[] = Array.isArray(w.slots) ? w.slots : [];
    const slots = emptySlots().map((_, j) => (j < panes && typeof given[j] === "string" ? (given[j] as string) : null));
    result.push({ number, panes, slots });
  });
  return { windows: result.sort(byNumber) };
}

/** 태그가 가리키는 window 를 만들고, 모자란 pane 을 태그가 가리키는 만큼만 늘린다. */
export function withTagWindows(layout: TerminalLayout, todos: BoardTodo[]): TerminalLayout {
  const need = new Map<number, number>();
  for (const slot of todos.flatMap((t) => t.panes)) {
    if (slot.pane < 1 || slot.pane > MAX_PANES || slot.window < 1) continue;
    need.set(slot.window, Math.max(need.get(slot.window) ?? 0, slot.pane));
  }

  const windows = layout.windows.map((w) => ({ ...w, panes: Math.max(w.panes, need.get(w.number) ?? 0) }));
  for (const [number, panes] of need) {
    if (!windows.some((w) => w.number === number)) windows.push({ number, panes, slots: emptySlots() });
  }
  return { windows: windows.sort(byNumber) };
}

const at = (todo: BoardTodo, window: number, pane: number) =>
  todo.panes.some((s) => s.window === window && s.pane === pane);

function todosAt(todos: BoardTodo[], window: number, pane: number): BoardTodo[] {
  return todos.filter((t) => at(t, window, pane));
}

function setSlot(layout: TerminalLayout, window: number, pane: number, id: string | null): TerminalLayout {
  return {
    windows: layout.windows.map((w) =>
      w.number !== window ? w : { ...w, slots: w.slots.map((s, i) => (i === pane - 1 ? id : s)) },
    ),
  };
}

function slotOf(layout: TerminalLayout, window: number, pane: number): string | null {
  return layout.windows.find((w) => w.number === window)?.slots[pane - 1] ?? null;
}

/** 이 창을 판의 모든 칸에서 뗀다. */
function unplace(layout: TerminalLayout, id: string): TerminalLayout {
  return { windows: layout.windows.map((w) => ({ ...w, slots: w.slots.map((s) => (s === id ? null : s)) })) };
}

/**
 * 카드를 옮긴다.
 *   - 칸의 할 일 카드 → 다른 칸: 그 할 일 하나만 태그를 옮긴다. 두 칸의 창과 다른 할 일은 그대로다.
 *   - 칸의 할 일 카드 → 숨기기·오늘 할 일 목록: 그 할 일 하나만 태그를 떼어 목록으로 돌아간다.
 * 아래는 할 일 없이 창만 놓인 카드다.
 *   - 칸 → 칸: 두 칸의 내용(할 일 태그와 창)을 통째로 맞바꾼다. 빈 칸이면 그냥 옮겨 간다.
 *   - 칸 → 숨기기: 창은 숨긴 창으로, 할 일은 태그를 떼어 오늘 할 일 목록으로 돌아간다.
 *   - 칸 → 오늘 할 일 목록: 할 일만 태그를 떼어 목록으로 돌아가고, 창은 그 칸에 그대로 남는다.
 *   - 숨긴 창 → 칸: 그 칸의 창 자리에 들어간다. 원래 있던 창은 숨긴 창이 되고, 할 일은 그대로다.
 *   - 할 일 → 칸: 그 칸에 태그를 붙인다. 한 칸에 여러 할 일을 올릴 수 있어 원래 있던 할 일도 그대로다.
 * 숨긴 창이나 목록의 할 일을 목록에 놓으면 아무 일도 없다.
 * `layout` 은 withTagWindows 를 거친 판이어야 한다.
 */
export function planMove(layout: TerminalLayout, todos: BoardTodo[], from: CardSource, to: CardTarget): Plan {
  const edits: PaneTagEdit[] = [];
  const retag = (todo: BoardTodo, remove?: PaneSlot, add?: PaneSlot) =>
    edits.push({ line: todo.line, title: todo.title, remove, add });

  if (from.kind === "cell" && from.todo) {
    const source = { window: from.window, pane: from.pane };
    if (to.kind === "cell") {
      if (to.window === from.window && to.pane === from.pane) return { layout, edits };
      edits.push({ ...from.todo, remove: source, add: { window: to.window, pane: to.pane } });
    } else {
      edits.push({ ...from.todo, remove: source });
    }
    return { layout, edits };
  }

  if (to.kind === "list") {
    if (from.kind === "cell") {
      for (const todo of todosAt(todos, from.window, from.pane)) retag(todo, { window: from.window, pane: from.pane });
    }
    return { layout, edits };
  }

  if (from.kind === "cell") {
    const source = { window: from.window, pane: from.pane };
    const moving = slotOf(layout, from.window, from.pane);

    if (to.kind === "hidden") {
      for (const todo of todosAt(todos, from.window, from.pane)) retag(todo, source);
      return { layout: setSlot(layout, from.window, from.pane, null), edits };
    }

    if (to.window === from.window && to.pane === from.pane) return { layout, edits };
    const target = { window: to.window, pane: to.pane };
    const staying = slotOf(layout, to.window, to.pane);
    for (const todo of todosAt(todos, from.window, from.pane)) retag(todo, source, target);
    for (const todo of todosAt(todos, to.window, to.pane)) retag(todo, target, source);
    const swapped = setSlot(setSlot(layout, to.window, to.pane, moving), from.window, from.pane, staying);
    return { layout: swapped, edits };
  }

  if (to.kind === "hidden") {
    return from.kind === "session" ? { layout: unplace(layout, from.id), edits } : { layout, edits };
  }

  const target = { window: to.window, pane: to.pane };
  if (from.kind === "session") {
    return { layout: setSlot(unplace(layout, from.id), to.window, to.pane, from.id), edits };
  }

  edits.push({ line: from.line, title: from.title, add: target });
  return { layout, edits };
}

/** pane 을 줄이면 사라지는 칸의 창은 숨긴 창으로, 할 일은 목록으로 돌아간다. */
export function planSetPanes(layout: TerminalLayout, todos: BoardTodo[], window: number, panes: number): Plan {
  const count = clampPanes(panes);
  const edits: PaneTagEdit[] = todos.flatMap((todo) =>
    todo.panes
      .filter((s) => s.window === window && s.pane > count)
      .map((s) => ({ line: todo.line, title: todo.title, remove: s })),
  );
  return {
    layout: {
      windows: layout.windows.map((w) =>
        w.number !== window ? w : { ...w, panes: count, slots: w.slots.map((s, i) => (i < count ? s : null)) },
      ),
    },
    edits,
  };
}

/** window 를 지우면 그 안의 창은 숨긴 창으로, 할 일은 목록으로 돌아간다. */
export function planRemoveWindow(layout: TerminalLayout, todos: BoardTodo[], window: number): Plan {
  const edits: PaneTagEdit[] = todos.flatMap((todo) =>
    todo.panes.filter((s) => s.window === window).map((s) => ({ line: todo.line, title: todo.title, remove: s })),
  );
  return { layout: { windows: layout.windows.filter((w) => w.number !== window) }, edits };
}

/** 맨 끝 번호 다음 번호로 pane 1개짜리 window 를 만든다. */
export function addWindow(layout: TerminalLayout): TerminalLayout {
  const number = Math.max(0, ...layout.windows.map((w) => w.number)) + 1;
  return { windows: [...layout.windows, { number, panes: 1, slots: emptySlots() }] };
}

/**
 * 이름이 같은 창을 칸에 저절로 놓는다. 창 이름(`/rename`)을 할 일 이름과 똑같이 지어 두면
 * 손으로 끌어 놓지 않아도 그 할 일 칸의 창이 된다 — 창은 다시 열 때마다 sessionId 가 바뀌어
 * 끌어 놓은 짝이 금방 끊기는데, 이름은 사용자가 붙인 그대로 남는다.
 *
 * 이미 살아 있는 창이 놓인 칸은 건드리지 않고, 다른 칸에 놓인 창도 끌어오지 않는다.
 * 비어 있거나 닫힌 창이 남은 칸에만, 아직 어느 칸에도 없는 창 중 이름이 그 칸 할 일과 같은 것을 놓는다.
 * `layout` 은 withTagWindows 를 거친 판이어야 한다.
 */
export function autoPair(layout: TerminalLayout, todos: BoardTodo[], sessions: TerminalSession[]): TerminalLayout {
  const live = new Set(sessions.map((s) => s.sessionId));
  const placed = new Set(layout.windows.flatMap((w) => w.slots).filter((id): id is string => !!id && live.has(id)));
  const name = (t: string) => t.trim();

  let next = layout;
  for (const w of layout.windows) {
    for (let pane = 1; pane <= w.panes; pane++) {
      const current = w.slots[pane - 1];
      if (current && live.has(current)) continue;
      const titles = new Set(todosAt(todos, w.number, pane).map((t) => name(t.title)));
      if (titles.size === 0) continue;
      const match = sessions.find((s) => !placed.has(s.sessionId) && titles.has(name(s.title)));
      if (!match) continue;
      placed.add(match.sessionId);
      next = setSlot(next, w.number, pane, match.sessionId);
    }
  }
  return next;
}

/** 판을 그릴 모양으로 엮는다. 닫힌 창이 남긴 sessionId 는 빈 자리로 본다. */
export function buildBoard(layout: TerminalLayout, todos: BoardTodo[], sessions: TerminalSession[]): Board {
  const byId = new Map(sessions.map((s) => [s.sessionId, s]));
  const merged = withTagWindows(layout, todos);
  const placed = new Set<string>();

  const windows = merged.windows.map((w) => ({
    number: w.number,
    panes: w.panes,
    cells: Array.from({ length: w.panes }, (_, i) => {
      const id = w.slots[i];
      const session = id ? (byId.get(id) ?? null) : null;
      if (session) placed.add(session.sessionId);
      return { pane: i + 1, todos: todosAt(todos, w.number, i + 1), session };
    }),
  }));

  return { windows, hidden: sessions.filter((s) => !placed.has(s.sessionId)) };
}

/** 화면이 서버에 보내는 판 조작. */
export type BoardAction =
  | { type: "move"; from: CardSource; to: CardTarget }
  | { type: "addWindow" }
  | { type: "setPanes"; window: number; panes: number }
  | { type: "removeWindow"; window: number };

/** 조작 하나를 계획으로 바꾼다. `layout` 은 withTagWindows 를 거친 판이어야 한다. */
export function planAction(layout: TerminalLayout, todos: BoardTodo[], action: BoardAction): Plan {
  switch (action.type) {
    case "move":
      return planMove(layout, todos, action.from, action.to);
    case "addWindow":
      return { layout: addWindow(layout), edits: [] };
    case "setPanes":
      return planSetPanes(layout, todos, action.window, action.panes);
    case "removeWindow":
      return planRemoveWindow(layout, todos, action.window);
  }
}
