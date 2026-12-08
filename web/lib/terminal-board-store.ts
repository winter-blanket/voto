import { editPaneTags, logicalToday, readBoardTodos } from "./daily-note.ts";
import { readTerminalLayout, writeTerminalLayout } from "./terminal-layout-store.ts";
import {
  autoPair,
  buildBoard,
  planAction,
  withTagWindows,
  type Board,
  type BoardAction,
  type BoardTodo,
} from "./terminal-layout.ts";
import { readTerminalSessions } from "./terminal-sessions-store.ts";

/*
 * 터미널 진행 현황판을 읽고 고친다. 서버 전용.
 * 판은 세 원본을 엮은 것이다 — 데일리 노트의 태그(할 일), 배치 파일(칸에 놓은 창),
 * Claude Code 의 상태 파일(창의 진행 상태). 엮는 규칙은 terminal-layout.ts 참고.
 */

async function readBoardTodosToday(): Promise<BoardTodo[]> {
  const todos = await readBoardTodos(logicalToday());
  return todos.map((t) => ({ line: t.line ?? -1, title: t.title, panes: t.panes }));
}

/**
 * 판을 읽는다. 이름이 할 일과 같은 창이 숨어 있으면 그 칸에 놓고(autoPair) 배치 파일에도 적는다 —
 * 적어 두어야 뒤이은 칸 맞바꾸기 같은 조작이 그 짝을 들고 움직인다. 바뀐 게 없으면 쓰지 않는다.
 */
export async function readBoard(): Promise<Board> {
  const [stored, todos, sessions] = await Promise.all([
    readTerminalLayout(),
    readBoardTodosToday(),
    readTerminalSessions(),
  ]);
  const tagged = withTagWindows(stored, todos);
  const layout = autoPair(tagged, todos, sessions);
  if (layout !== tagged) await writeTerminalLayout(layout);
  return buildBoard(layout, todos, sessions);
}

/**
 * 조작을 적용한다. 태그가 저절로 만든 window 도 이때 배치 파일에 함께 적힌다.
 * 노트를 먼저 고치고 배치를 나중에 쓴다 — 노트 쓰기가 실패하면 배치도 그대로 둔다.
 */
export async function applyBoardAction(action: BoardAction): Promise<Board> {
  const [layout, todos, sessions] = await Promise.all([
    readTerminalLayout(),
    readBoardTodosToday(),
    readTerminalSessions(),
  ]);

  // 닫힌 창을 칸에 놓으려 하면 무시한다.
  const movingDead =
    action.type === "move" &&
    action.from.kind === "session" &&
    !sessions.some((s) => s.sessionId === (action.from as { id: string }).id);
  if (!movingDead) {
    const plan = planAction(withTagWindows(layout, todos), todos, action);
    await editPaneTags(logicalToday(), plan.edits);
    await writeTerminalLayout(plan.layout);
  }

  return readBoard();
}
