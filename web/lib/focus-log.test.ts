import { test } from "node:test";
import assert from "node:assert/strict";
import { formatFocusHours, parseFocusSection, totalFocusMinutes } from "./focus-log.ts";

const note = `# 오늘 할 일

- [ ] A

# 오늘 집중

| 시간 | 구분 | 길이 | 할 일 |
| -- | -- | -- | -- |
| 10:00-10:50 | 집중 | 50분 | A<br>B \\| C |
| 10:50-11:00 | 휴식 | 10분 |  |
| 11:00-11:25 | 집중 | 25분 | D |
| 11:30- | 집중 |  | E |

# 오늘 일기

| 시간 | 기록 | 할 일 |
| -- | -- | -- |
| AM 10:00 | 10:00-10:50 | x |
`;

test("집중 표를 구간으로 읽고, 일기 표는 건드리지 않는다", () => {
  const sessions = parseFocusSection(note);
  assert.equal(sessions.length, 4);
  assert.deepEqual(sessions[0], { kind: "focus", start: "10:00", end: "10:50", minutes: 50, todos: ["A", "B | C"] });
  assert.deepEqual(sessions[1], { kind: "rest", start: "10:50", end: "11:00", minutes: 10, todos: [] });
  assert.deepEqual(sessions[3], { kind: "focus", start: "11:30", end: null, minutes: null, todos: ["E"] });
});

test("총 집중은 끝난 집중만 더한다", () => {
  assert.equal(totalFocusMinutes(parseFocusSection(note)), 75);
  assert.deepEqual(parseFocusSection("# 오늘 할 일\n"), []);
});

test("시간 표기", () => {
  assert.equal(formatFocusHours(0), "");
  assert.equal(formatFocusHours(210), "3.5시간");
  assert.equal(formatFocusHours(120), "2시간");
  assert.equal(formatFocusHours(25), "0.4시간");
  assert.equal(formatFocusHours(2), "0.1시간");
});
