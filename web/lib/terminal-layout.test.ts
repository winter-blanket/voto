import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addWindow,
  autoPair,
  buildBoard,
  EMPTY_LAYOUT,
  normalizeLayout,
  planMove,
  planRemoveWindow,
  planSetPanes,
  withTagWindows,
  type BoardTodo,
  type TerminalLayout,
} from "./terminal-layout.ts";
import type { TerminalSession } from "./terminal-sessions.ts";

const session = (id: string): TerminalSession => ({
  sessionId: id,
  title: `창 ${id}`,
  folder: "work",
  state: "running",
  since: 0,
  startedAt: 0,
});
const todo = (line: number, title: string, ...panes: [number, number][]): BoardTodo => ({
  line,
  title,
  panes: panes.map(([window, pane]) => ({ window, pane })),
});
const layoutOf = (...windows: [number, number, (string | null)[]][]): TerminalLayout => ({
  windows: windows.map(([number, panes, slots]) => ({
    number,
    panes,
    slots: [...slots, null, null, null, null].slice(0, 4),
  })),
});

test("normalizeLayout: 번호 없던 옛 파일은 놓인 순서대로 번호를 매기고 hidden 은 버린다", () => {
  assert.deepEqual(normalizeLayout({ windows: [{ id: "a", panes: 3, slots: ["x"] }, { id: "b", panes: 9 }], hidden: ["y"] }), {
    windows: [
      { number: 1, panes: 3, slots: ["x", null, null, null] },
      { number: 2, panes: 4, slots: [null, null, null, null] },
    ],
  });
  assert.deepEqual(normalizeLayout(null), EMPTY_LAYOUT);
});

test("withTagWindows: 없는 window 를 태그가 가리키는 가장 큰 pane 까지만 만든다", () => {
  const l = withTagWindows(layoutOf([1, 1, []]), [todo(3, "a", [2, 1]), todo(4, "b", [1, 3])]);
  assert.deepEqual(
    l.windows.map((w) => [w.number, w.panes]),
    [
      [1, 3],
      [2, 1],
    ],
  );
});

test("addWindow: 끝 번호 다음, pane 1개", () => {
  assert.deepEqual(addWindow(layoutOf([1, 2, []], [3, 1, []])).windows.at(-1), {
    number: 4,
    panes: 1,
    slots: [null, null, null, null],
  });
});

test("planMove 칸→칸: 할 일 태그와 창을 통째로 맞바꾼다", () => {
  const todos = [todo(3, "가", [1, 1]), todo(4, "나", [1, 2])];
  const plan = planMove(layoutOf([1, 2, ["s1", "s2"]]), todos, { kind: "cell", window: 1, pane: 1 }, { kind: "cell", window: 1, pane: 2 });
  assert.deepEqual(plan.layout.windows[0].slots.slice(0, 2), ["s2", "s1"]);
  assert.deepEqual(plan.edits, [
    { line: 3, title: "가", remove: { window: 1, pane: 1 }, add: { window: 1, pane: 2 } },
    { line: 4, title: "나", remove: { window: 1, pane: 2 }, add: { window: 1, pane: 1 } },
  ]);
});

test("planMove 칸→숨기기: 창은 칸에서 빠지고 할 일은 태그를 뗀다", () => {
  const plan = planMove(layoutOf([1, 1, ["s1"]]), [todo(3, "가", [1, 1])], { kind: "cell", window: 1, pane: 1 }, { kind: "hidden" });
  assert.equal(plan.layout.windows[0].slots[0], null);
  assert.deepEqual(plan.edits, [{ line: 3, title: "가", remove: { window: 1, pane: 1 }, add: undefined }]);
});

test("planMove 칸→목록: 할 일만 태그를 떼고 창은 칸에 남는다", () => {
  const todos = [todo(3, "가", [1, 1]), todo(4, "나", [1, 1], [2, 1])];
  const layout = layoutOf([1, 1, ["s1"]], [2, 1, []]);
  const plan = planMove(layout, todos, { kind: "cell", window: 1, pane: 1 }, { kind: "list" });
  assert.equal(plan.layout, layout);
  assert.deepEqual(plan.edits, [
    { line: 3, title: "가", remove: { window: 1, pane: 1 }, add: undefined },
    { line: 4, title: "나", remove: { window: 1, pane: 1 }, add: undefined },
  ]);
});

test("planMove 숨긴 창·목록 할 일→목록: 아무 일도 없다", () => {
  const layout = layoutOf([1, 1, ["s1"]]);
  for (const from of [{ kind: "session", id: "s2" }, { kind: "todo", line: 7, title: "새 일" }] as const) {
    const plan = planMove(layout, [todo(3, "가", [1, 1])], from, { kind: "list" });
    assert.equal(plan.layout, layout);
    assert.deepEqual(plan.edits, []);
  }
});

test("planMove 숨긴 창→칸: 창 자리만 바뀌고 할 일은 그대로", () => {
  const plan = planMove(layoutOf([1, 2, ["s1", null]]), [todo(3, "가", [1, 2])], { kind: "session", id: "s9" }, { kind: "cell", window: 1, pane: 1 });
  assert.deepEqual(plan.layout.windows[0].slots.slice(0, 2), ["s9", null]);
  assert.deepEqual(plan.edits, []);
});

test("planMove 할 일→칸: 태그를 붙이고, 원래 있던 할 일도 그 칸에 그대로 둔다", () => {
  const plan = planMove(layoutOf([1, 1, ["s1"]]), [todo(3, "가", [1, 1])], { kind: "todo", line: 7, title: "새 일" }, { kind: "cell", window: 1, pane: 1 });
  assert.deepEqual(plan.layout.windows[0].slots[0], "s1");
  assert.deepEqual(plan.edits, [{ line: 7, title: "새 일", add: { window: 1, pane: 1 } }]);
});

test("planMove 칸의 할 일 카드→칸: 그 할 일만 옮기고 창과 다른 할 일은 그대로", () => {
  const todos = [todo(3, "가", [2, 1]), todo(4, "나", [2, 1]), todo(5, "다", [1, 1])];
  const layout = layoutOf([1, 1, ["s1"]], [2, 1, ["s2"]]);
  const from = { kind: "cell", window: 2, pane: 1, todo: { line: 4, title: "나" } } as const;
  const plan = planMove(layout, todos, from, { kind: "cell", window: 1, pane: 1 });
  assert.equal(plan.layout, layout);
  assert.deepEqual(plan.edits, [{ line: 4, title: "나", remove: { window: 2, pane: 1 }, add: { window: 1, pane: 1 } }]);
  assert.deepEqual(planMove(layout, todos, from, { kind: "cell", window: 2, pane: 1 }).edits, []);
});

test("planMove 칸의 할 일 카드→숨기기·목록: 그 할 일만 태그를 떼고 창은 칸에 남는다", () => {
  const todos = [todo(3, "가", [1, 1]), todo(4, "나", [1, 1])];
  const layout = layoutOf([1, 1, ["s1"]]);
  const from = { kind: "cell", window: 1, pane: 1, todo: { line: 3, title: "가" } } as const;
  for (const to of [{ kind: "hidden" }, { kind: "list" }] as const) {
    const plan = planMove(layout, todos, from, to);
    assert.equal(plan.layout, layout);
    assert.deepEqual(plan.edits, [{ line: 3, title: "가", remove: { window: 1, pane: 1 } }]);
  }
});

test("planSetPanes·planRemoveWindow: 사라지는 칸의 할 일은 태그를 뗀다", () => {
  const todos = [todo(3, "가", [1, 3]), todo(4, "나", [1, 1], [2, 1])];
  const shrink = planSetPanes(layoutOf([1, 3, ["a", "b", "c"]]), todos, 1, 2);
  assert.deepEqual(shrink.layout.windows[0].slots, ["a", "b", null, null]);
  assert.deepEqual(shrink.edits, [{ line: 3, title: "가", remove: { window: 1, pane: 3 } }]);

  const removed = planRemoveWindow(layoutOf([1, 3, []], [2, 1, []]), todos, 1);
  assert.deepEqual(removed.layout.windows.map((w) => w.number), [2]);
  assert.equal(removed.edits.length, 2);
});

test("buildBoard: 칸마다 할 일과 창을 묶고, 놓이지 않은 창은 숨긴 창으로", () => {
  const board = buildBoard(layoutOf([1, 1, ["s1"]]), [todo(3, "가", [1, 1]), todo(4, "나", [2, 1])], [
    session("s1"),
    session("s2"),
  ]);
  assert.deepEqual(board.windows.map((w) => w.number), [1, 2]);
  assert.equal(board.windows[0].cells[0].session?.sessionId, "s1");
  assert.equal(board.windows[0].cells[0].todos[0].title, "가");
  assert.equal(board.windows[1].cells[0].session, null);
  assert.deepEqual(board.hidden.map((s) => s.sessionId), ["s2"]);
});

test("buildBoard: 닫힌 창이 남긴 id 는 빈 자리", () => {
  const board = buildBoard(layoutOf([1, 1, ["dead"]]), [], []);
  assert.equal(board.windows[0].cells[0].session, null);
});

test("autoPair: 이름이 칸의 할 일과 같은 숨은 창을 빈 칸·닫힌 창 칸에 놓는다", () => {
  const named = (id: string, title: string): TerminalSession => ({ ...session(id), title });
  const todos = [todo(1, "글 쓰기", [1, 1]), todo(2, " 배포 ", [1, 2]), todo(3, "검토", [2, 1])];
  const layout = layoutOf([1, 2, [null, "dead"]], [2, 1, ["b"]]);
  const sessions = [named("a", "글 쓰기"), named("c", "배포"), named("b", "아무 창"), named("d", "검토")];
  const paired = autoPair(layout, todos, sessions);
  // 빈 칸·닫힌 창 칸은 이름으로 채우고, 살아 있는 창(b)이 놓인 칸은 그대로 둔다.
  assert.deepEqual(paired, layoutOf([1, 2, ["a", "c"]], [2, 1, ["b"]]));
  assert.equal(buildBoard(paired, todos, sessions).hidden.map((s) => s.sessionId).join(), "d");
});

test("autoPair: 이미 다른 칸에 놓인 창은 끌어오지 않고, 짝이 없으면 판을 그대로 돌려준다", () => {
  const sessions = [{ ...session("a"), title: "글 쓰기" }];
  const todos = [todo(1, "글 쓰기", [1, 2])];
  const layout = layoutOf([1, 2, ["a", null]]);
  assert.equal(autoPair(layout, todos, sessions), layout);
});
