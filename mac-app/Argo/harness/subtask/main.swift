import Foundation

// 하위 작업 하네스 — SubTaskStore 파싱·완료·연결.
// 실행: ./harness/run.sh subtask

var failures = 0
var checks = 0

func expect<T: Equatable>(_ actual: T, _ expected: T, _ label: String) {
    checks += 1
    if actual != expected {
        failures += 1
        print("FAIL  \(label)\n        기대: \(expected)\n        실제: \(actual)")
    }
}

// 파일 내용
let file = "- [ ] 재시도 테스트 추가\n- [x] (21:30) 문구 다듬기\n- [ ] 로그 정리\n"
expect(SubTaskStore.parseOpen(file), ["재시도 테스트 추가", "로그 정리"], "남은 것만 파싱")
expect(SubTaskStore.parseOpen(""), [], "빈 파일")
expect(
    SubTaskStore.markDone("로그 정리", in: file, time: "10:05"),
    "- [ ] 재시도 테스트 추가\n- [x] (21:30) 문구 다듬기\n- [x] (10:05) 로그 정리\n",
    "완료 표시"
)
expect(SubTaskStore.markDone("없는 것", in: file, time: "10:05"), nil, "없는 줄은 nil")
expect(SubTaskStore.markDone("문구 다듬기", in: file, time: "10:05"), nil, "이미 끝난 줄은 nil")

// 데일리 노트에 하위 할 일 달기
let note = """
# 오늘 할 일

### [[프로젝트]]
- [ ] (+1) (#1 pane2) 기능 추가
- [ ] (#1 pane1) 다른 일
# 오늘 일기
"""
let added = SubTaskStore.addChildLine(under: "기능 추가", text: "재시도 테스트", in: note)
expect(added?.contains("- [ ] (+1) (#1 pane2) 기능 추가\n  - [x] 재시도 테스트\n- [ ] (#1 pane1) 다른 일") ?? false, true, "할 일 바로 밑에 삽입")
expect(SubTaskStore.addChildLine(under: "기능 추가", text: "재시도 테스트", in: added ?? "") , nil, "같은 줄 중복 안 함")
let second = SubTaskStore.addChildLine(under: "기능 추가", text: "문구", in: added ?? "")
expect(second?.contains("  - [x] 재시도 테스트\n  - [x] 문구\n- [ ] (#1 pane1) 다른 일") ?? false, true, "기존 하위 할 일 뒤에 이어 붙임")
expect(SubTaskStore.addChildLine(under: "없는 일", text: "x", in: note), nil, "할 일 없으면 nil")
expect(SubTaskStore.addChildLine(under: "기능", text: "x", in: note), nil, "부분 일치는 안 됨")

// 연결: 대화 이름 == 할 일 제목
func item(_ title: String, _ w: Int, _ p: String) -> PaneItem {
    PaneItem(windowId: w, paneId: p, title: title, parentName: nil, parentType: nil)
}
let sessions = [LiveSession(sessionId: "s1", name: "기능 추가"), LiveSession(sessionId: "s2", name: "엉뚱한 대화")]
let files = ["s1": "- [ ] A\n- [x] (1:00) B\n- [ ] C\n", "s2": "- [ ] 남의 것\n"]
let tasks = SubTaskStore.subTasks(
    for: [item("기능 추가", 1, "2"), item("다른 일", 1, "1")], sessions: sessions, readTasks: { files[$0] }
)
expect(tasks.map(\.text), ["A", "C"], "이름이 같은 대화의 것만")
expect(tasks.map(\.paneId), ["2", "2"], "pane 자리")
expect(SubTaskStore.subTasks(for: [item("기능 추가", 1, "2")], sessions: [], readTasks: { files[$0] }).count, 0, "대화가 없으면 없음")
let twice = SubTaskStore.subTasks(for: [item("기능 추가", 1, "2"), item("기능 추가", 2, "1")], sessions: sessions, readTasks: { files[$0] })
expect(twice.count, 4, "다른 window·pane 에 같은 할 일이면 각각 보임")

// 웹 배치 파일
let layoutJSON = #"{"windows":[{"number":1,"panes":2,"slots":["s2",null]},{"number":2,"panes":1,"slots":["s1"]}]}"#
let layout = SubTaskStore.parseLayout(Data(layoutJSON.utf8))
expect(layout, ["1:1": "s2", "2:1": "s1"], "배치 파일 파싱")
expect(SubTaskStore.parseLayout(Data("[]".utf8)), [:], "깨진 배치는 빈 값")

// 배치로 연결: 이름이 달라도 그 칸에 놓인 대화의 것이 보인다. 할 일은 pane 의 첫 할 일.
let byLayout = SubTaskStore.subTasks(
    for: [item("다른 일", 1, "1")], sessions: sessions, layout: layout, readTasks: { files[$0] }
)
expect(byLayout.map(\.text), ["남의 것"], "배치로 붙은 대화")
expect(byLayout.first?.todoTitle, "다른 일", "배치로 붙으면 pane 의 첫 할 일 밑에 기록")
// 배치와 이름이 같은 대화를 가리키면 한 번만
let both = SubTaskStore.subTasks(
    for: [item("기능 추가", 2, "1")], sessions: sessions, layout: layout, readTasks: { files[$0] }
)
expect(both.map(\.text), ["A", "C"], "배치와 이름이 같은 대화는 중복 없이")
// 배치의 대화가 이미 닫혔으면(없으면) 무시
expect(SubTaskStore.subTasks(for: [item("x", 1, "1")], sessions: [], layout: layout, readTasks: { files[$0] }).count, 0, "닫힌 대화는 무시")
// 한 pane 에 할 일이 여럿이면 이름이 맞는 할 일에 기록
let multi = SubTaskStore.subTasks(
    for: [item("첫째", 1, "2"), item("기능 추가", 1, "2")], sessions: sessions, readTasks: { files[$0] }
)
expect(multi.first?.todoTitle, "기능 추가", "이름이 맞는 할 일에 기록")

print(failures == 0 ? "✓ \(checks)개 통과" : "✗ \(failures)/\(checks) 실패")
exit(failures == 0 ? 0 : 1)
