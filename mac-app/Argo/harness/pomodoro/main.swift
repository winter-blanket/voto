import Foundation

// 뽀모도로 순수 로직 하네스 — PomodoroLogic·FocusSection.
// 실행: ./harness/run.sh pomodoro

var failures = 0
var checks = 0

func expect<T: Equatable>(_ actual: T, _ expected: T, _ label: String) {
    checks += 1
    if actual != expected {
        failures += 1
        print("FAIL  \(label)\n        기대: \(expected)\n        실제: \(actual)")
    }
}

func at(_ hhmm: String, sec: Int = 0) -> Date {
    let p = hhmm.split(separator: ":").map { Int($0)! }
    var c = Calendar.current.dateComponents([.year, .month, .day], from: Date())
    c.hour = p[0]; c.minute = p[1]; c.second = sec
    return Calendar.current.date(from: c)!
}

func item(_ w: Int, _ p: String, _ t: String) -> PaneItem {
    PaneItem(windowId: w, paneId: p, title: t, parentName: nil, parentType: nil)
}

// 포맷
expect(PomodoroLogic.remainingLabel(25 * 60), "25:00", "남은 시간 25분")
expect(PomodoroLogic.remainingLabel(0.2), "00:01", "남은 시간 올림")
expect(PomodoroLogic.remainingLabel(-3), "00:00", "남은 시간 음수")
expect(PomodoroLogic.overtimeLabel(0.4), "+00:00", "넘긴 시간 내림")
expect(PomodoroLogic.overtimeLabel(61), "+01:01", "넘긴 시간 1분 1초")
expect(PomodoroLogic.overtimeLabel(75 * 60), "+75:00", "넘긴 시간 60분 넘게")
expect(PomodoroLogic.overtimeLabel(-5), "+00:00", "넘긴 시간 음수")
expect(PomodoroLogic.rangeLabel(start: at("10:00"), end: at("10:50")), "10:00-10:50", "구간")
expect(PomodoroLogic.openRangeLabel(start: at("09:05")), "09:05-", "열린 구간")
expect(PomodoroLogic.durationLabel(start: at("18:00", sec: 50), end: at("18:01", sec: 10)), "1분", "길이는 분 단위 절삭에서")
expect(PomodoroLogic.durationLabel(start: at("10:00"), end: at("10:50")), "50분", "길이 50분")

// 할 일 모으기 — 처음 본 순서, 중복 제거, 창→pane 숫자순
var seen = PomodoroLogic.mergeTitles([], with: [item(1, "10", "C"), item(1, "2", "B"), item(1, "1", "A")])
expect(seen, ["A", "B", "C"], "pane 숫자순")
seen = PomodoroLogic.mergeTitles(seen, with: [item(2, "1", "D"), item(1, "1", "A")])
expect(seen, ["A", "B", "C", "D"], "누적·중복 제거")
expect(PomodoroLogic.renderTodos(seen), "A<br>B<br>C<br>D", "할 일 칸")

// FocusSection
let note = """
# 오늘 할 일

- [ ] (#1 pane1) A

# 오늘 일기

| 시간 | 기록 | 할 일 |
| -- | -- | -- |
"""
var s = FocusSection.upsert(.init(range: "10:00-", kind: .focus, length: "", todos: ""), in: note)
expect(s.contains("# 오늘 집중\n\n| 시간 | 구분 | 길이 | 할 일 |\n| -- | -- | -- | -- |\n| 10:00- | 집중 |  |  |\n\n# 오늘 일기"), true, "일기 앞에 섹션 생성")
s = FocusSection.upsert(.init(range: "10:00-", kind: .focus, length: "", todos: "A|B"), in: s)
expect(FocusSection.parseRows(from: s).count, 1, "열린 행 갱신은 한 줄")
expect(FocusSection.parseRows(from: s)[0].todos, "A\\|B", "파이프 이스케이프")
s = FocusSection.upsert(.init(range: "10:00-10:50", kind: .focus, length: "50분", todos: "A<br>B"), in: s)
s = FocusSection.upsert(.init(range: "10:50-", kind: .rest, length: "", todos: ""), in: s)
var rows = FocusSection.parseRows(from: s)
expect(rows.map(\.range), ["10:00-10:50", "10:50-"], "닫힌 집중 + 열린 휴식")
expect(rows.map(\.kind), [.focus, .rest], "구분")
s = FocusSection.upsert(.init(range: "10:50-11:00", kind: .rest, length: "10분", todos: ""), in: s)
rows = FocusSection.parseRows(from: s)
expect(rows.last?.length, "10분", "휴식 마감")
s = FocusSection.upsert(.init(range: "11:00-", kind: .focus, length: "", todos: ""), in: s)
s = FocusSection.remove(key: "11:00 집중", in: s)
expect(FocusSection.parseRows(from: s).count, 2, "1분 미만 구간 제거")
expect(FocusSection.remove(key: "23:00 집중", in: s), s, "없는 키는 그대로")

// 일기 섹션이 없는 노트
let bare = "# 오늘 할 일\n\n- [ ] A\n"
let b = FocusSection.upsert(.init(range: "10:00-", kind: .focus, length: "", todos: ""), in: bare)
expect(b.hasSuffix("# 오늘 집중\n\n| 시간 | 구분 | 길이 | 할 일 |\n| -- | -- | -- | -- |\n| 10:00- | 집중 |  |  |\n"), true, "파일 끝에 섹션")

print(failures == 0 ? "✓ \(checks)개 통과" : "✗ \(failures)/\(checks)개 실패")
exit(failures == 0 ? 0 : 1)
