/*
 * Voto 앱의 자리(window·pane) 표현과 대표 자리 고르기.
 *
 * daily-note.ts 에서 떼어 둔 이유는 그쪽이 node:fs 를 쓰는 서버 전용 모듈이기 때문이다.
 * 자리 정보는 화면에서도 필요한데(제목 앞 원형 배지), 클라이언트 컴포넌트가 daily-note 에서
 * 값을 가져오면 fs 가 브라우저 번들로 끌려와 빌드가 깨진다. 순수 로직만 여기 둔다.
 */

/** 할 일에 붙은 Voto 앱 자리 — `(#1 pane2)`, 레거시 `(pane 2)` 는 window #1 로 읽는다. */
export type PaneSlot = { window: number; pane: number };

/** 여러 자리에 올라가 있으면 가장 앞선 자리(window → pane 순)를 대표로 삼는다. */
export function firstSlot(todo: { panes: PaneSlot[] }): PaneSlot | null {
  return todo.panes.reduce<PaneSlot | null>(
    (best, slot) =>
      !best || slot.window < best.window || (slot.window === best.window && slot.pane < best.pane) ? slot : best,
    null,
  );
}
