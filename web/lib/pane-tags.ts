import type { PaneSlot } from "./pane-slot";

/*
 * 할 일 줄의 window·pane 태그 `(#W paneP)` 바꿔 쓰기 — 순수 로직.
 *
 * 줄 규격은 claude-plugin/skills/voto-notes/SKILL.md §3.3 이다: `- [ ] (+2) (#1 pane1)(#2 pane3) 제목`.
 * 미룸 접두사 `(+N)` 이 태그 앞, 태그는 공백 없이 연달아 붙고, pane 뒤에도 공백이 없다.
 * 레거시 `(pane P)` 는 window #1 로 읽고, 고쳐 쓸 때 새 문법으로 정규화한다(Voto 앱과 같은 규칙).
 */

export type PaneTagEdit = {
  /** 데일리 노트에서의 줄 번호(0부터). */
  line: number;
  /** 줄을 다시 찾을 때 대조하는 할 일 제목. */
  title: string;
  /** 떼어낼 자리. */
  remove?: PaneSlot;
  /** 붙일 자리. */
  add?: PaneSlot;
};

const ITEM = /^(\s*- \[[ x-]\]\s*)(\(\+\d+\)\s*)?((?:\((?:#\d+\s+)?pane\s*\d+\)\s*)*)(.*)$/;
const TAG = /\((?:#(\d+)\s+)?pane\s*(\d+)\)/g;

const same = (a: PaneSlot, b: PaneSlot) => a.window === b.window && a.pane === b.pane;

export function formatPaneTag(slot: PaneSlot): string {
  return `(#${slot.window} pane${slot.pane})`;
}

/** 할 일 줄 하나의 태그에서 remove 를 떼고 add 를 붙인다. 할 일 줄이 아니면 그대로 돌려준다. */
export function rewritePaneTags(line: string, edit: Pick<PaneTagEdit, "remove" | "add">): string {
  const match = line.match(ITEM);
  if (!match) return line;
  const [, head, postponed = "", tagText, title] = match;

  let slots: PaneSlot[] = [...tagText.matchAll(TAG)].map((t) => ({
    window: Number(t[1] ?? 1),
    pane: Number(t[2]),
  }));
  if (edit.remove) slots = slots.filter((s) => !same(s, edit.remove!));
  if (edit.add && !slots.some((s) => same(s, edit.add!))) slots.push(edit.add);

  const tags = slots.map(formatPaneTag).join("");
  return [head.trimEnd(), postponed.trim(), tags, title.trim()].filter(Boolean).join(" ");
}
