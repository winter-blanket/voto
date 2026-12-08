import { test } from "node:test";
import assert from "node:assert/strict";
import { rewritePaneTags } from "./pane-tags.ts";

const w = (window: number, pane: number) => ({ window, pane });

test("태그를 붙인다 — 미룸 접두사 뒤, 제목 앞", () => {
  assert.equal(rewritePaneTags("- [ ] 할 일", { add: w(2, 1) }), "- [ ] (#2 pane1) 할 일");
  assert.equal(rewritePaneTags("- [ ] (+2) 할 일", { add: w(1, 3) }), "- [ ] (+2) (#1 pane3) 할 일");
  assert.equal(rewritePaneTags("- [ ] (#1 pane1) 할 일", { add: w(2, 3) }), "- [ ] (#1 pane1)(#2 pane3) 할 일");
});

test("태그를 떼거나 바꾼다", () => {
  assert.equal(rewritePaneTags("- [ ] (+1) (#1 pane2) 할 일", { remove: w(1, 2) }), "- [ ] (+1) 할 일");
  assert.equal(rewritePaneTags("- [ ] (#1 pane1)(#2 pane3) 할 일", { remove: w(2, 3), add: w(1, 4) }), "- [ ] (#1 pane1)(#1 pane4) 할 일");
});

test("레거시 (pane P) 는 window 1 로 읽어 새 문법으로", () => {
  assert.equal(rewritePaneTags("- [ ] (pane 2) 할 일", { add: w(2, 1) }), "- [ ] (#1 pane2)(#2 pane1) 할 일");
});

test("할 일 줄이 아니면 그대로, 이미 있는 태그는 겹치지 않는다", () => {
  assert.equal(rewritePaneTags("### [[프로젝트]]", { add: w(1, 1) }), "### [[프로젝트]]");
  assert.equal(rewritePaneTags("- [ ] (#1 pane1) 할 일", { add: w(1, 1) }), "- [ ] (#1 pane1) 할 일");
});
