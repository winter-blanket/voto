import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatElapsed,
  parseTranscriptTitles,
  pickTitle,
  projectSlug,
  sortSessions,
  toSession,
  toState,
  type SessionFile,
} from "./terminal-sessions.ts";

const file = (over: Partial<SessionFile> = {}): SessionFile => ({
  pid: 1,
  sessionId: "s1",
  cwd: "/Users/me/work",
  startedAt: 1000,
  name: "work-ca",
  nameSource: "derived",
  status: "idle",
  statusUpdatedAt: 5000,
  ...over,
});

test("toState: busy·shell(백그라운드 작업 중)은 진행 중, waiting 은 응답 필요, 나머지는 완료", () => {
  assert.equal(toState("busy"), "running");
  assert.equal(toState("shell"), "running");
  assert.equal(toState("waiting"), "waiting");
  assert.equal(toState("idle"), "done");
  assert.equal(toState(undefined), "done");
});

test("parseTranscriptTitles: 가장 나중 제목을 쓰고 잘린 줄은 건너뛴다", () => {
  const text = [
    'ai-title","aiTitle":"잘린 줄"}',
    JSON.stringify({ type: "ai-title", aiTitle: "옛 제목" }),
    JSON.stringify({ type: "user", message: "ai-title 이라는 말이 들어간 본문" }),
    JSON.stringify({ type: "ai-title", aiTitle: "새 제목" }),
    JSON.stringify({ type: "custom-title", customTitle: "블로그" }),
  ].join("\n");
  assert.deepEqual(parseTranscriptTitles(text), { aiTitle: "새 제목", customTitle: "블로그" });
});

test("pickTitle: 직접 붙인 이름 → custom-title → ai-title → 기본 이름", () => {
  assert.equal(pickTitle({ name: "내 창", nameSource: "user" }, { aiTitle: "자동" }), "내 창");
  assert.equal(pickTitle({ name: "work-ca", nameSource: "derived" }, { customTitle: "직접", aiTitle: "자동" }), "직접");
  assert.equal(pickTitle({ name: "work-ca", nameSource: "derived" }, { aiTitle: "자동" }), "자동");
  assert.equal(pickTitle({ name: "work-ca", nameSource: "derived" }, {}), "work-ca");
});

test("projectSlug: 영숫자 아닌 글자를 - 로", () => {
  assert.equal(projectSlug("/Users/me/work"), "-Users-me-work");
  assert.equal(projectSlug("/a/.claude/worktrees/x_y"), "-a--claude-worktrees-x-y");
});

test("toSession: 폴더 이름과 waiting 사유", () => {
  const waiting = toSession(file({ status: "waiting", waitingFor: "permission prompt" }), {});
  assert.equal(waiting.folder, "work");
  assert.equal(waiting.state, "waiting");
  assert.equal(waiting.waitingFor, "permission prompt");
  assert.equal(waiting.since, 5000);

  const done = toSession(file({ waitingFor: "permission prompt" }), {});
  assert.equal(done.waitingFor, undefined);
});

test("sortSessions: 연 순서", () => {
  const a = toSession(file({ sessionId: "a", startedAt: 3 }), {});
  const b = toSession(file({ sessionId: "b", startedAt: 1 }), {});
  assert.deepEqual(sortSessions([a, b]).map((s) => s.sessionId), ["b", "a"]);
});

test("formatElapsed", () => {
  assert.equal(formatElapsed(30_000), "방금");
  assert.equal(formatElapsed(3 * 60_000), "3분");
  assert.equal(formatElapsed(60 * 60_000), "1시간");
  assert.equal(formatElapsed(80 * 60_000), "1시간 20분");
  assert.equal(formatElapsed(-5), "방금");
});
