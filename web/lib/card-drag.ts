import type { BoardAction, CardSource } from "./terminal-layout";

/*
 * 카드 끌어 놓기의 짐 — 끌고 가는 카드가 어디서 왔는지(CardSource)를 dataTransfer 에 싣는다.
 * 오늘 할 일 목록(DraggableTodo)과 터미널 현황판(TerminalStatus)이 서로 다른 컴포넌트라
 * React 상태가 아니라 브라우저의 dataTransfer 로 주고받는다. 전용 형식 이름을 써서
 * 다른 것(파일·글자)을 끌어 올 때는 놓을 자리가 반응하지 않게 한다.
 */
export const CARD_DRAG_TYPE = "application/x-voto-card";

/*
 * 끄는 동안(dragover)에는 보안상 짐의 내용은 못 읽고 형식 이름만 보인다. 그래서 출처 종류를
 * 빈 형식 하나로 따로 실어, 놓을 자리가 받을 카드에만 반응하게 한다 — 예를 들어 오늘 할 일 목록은
 * 판의 칸에서 온 카드에만 테두리를 띄운다.
 */
export const cardKindType = (kind: CardSource["kind"]) => `${CARD_DRAG_TYPE}-${kind}`;

export function writeCardSource(e: React.DragEvent, source: CardSource): void {
  e.dataTransfer.setData(CARD_DRAG_TYPE, JSON.stringify(source));
  e.dataTransfer.setData(cardKindType(source.kind), "");
  e.dataTransfer.effectAllowed = "move";
}

export function readCardSource(e: React.DragEvent): CardSource | null {
  try {
    return JSON.parse(e.dataTransfer.getData(CARD_DRAG_TYPE)) as CardSource;
  } catch {
    return null;
  }
}

/*
 * 판 조작은 현황판(TerminalStatus)이 보낸다 — 막 고친 판을 옛 응답으로 되돌리지 않는 장치가
 * 거기 있어서다. 판 바깥의 놓을 자리(오늘 할 일 목록)는 이 이벤트로 조작을 넘긴다.
 */
export const BOARD_ACTION_EVENT = "voto:board-action";

export function requestBoardAction(action: BoardAction): void {
  window.dispatchEvent(new CustomEvent<BoardAction>(BOARD_ACTION_EVENT, { detail: action }));
}
