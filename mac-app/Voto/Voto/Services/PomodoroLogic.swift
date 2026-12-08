import Foundation

/// 집중 시간 길이. 원시값이 곧 분이다.
enum FocusLength: Int, CaseIterable, Identifiable {
    case m25 = 25
    case m50 = 50

    var id: Int { rawValue }
    var seconds: TimeInterval { TimeInterval(rawValue * 60) }
    var label: String { "\(rawValue)분" }
}

/// 뽀모도로의 순수 계산부 — 시각 포맷, 하던 일 모으기·렌더링.
/// 상태·타이머·파일 쓰기는 `PomodoroService` 가 갖는다. 기록 규격은 `voto/claude-plugin/skills/voto-notes/SKILL.md` 의 `# 오늘 집중`.
enum PomodoroLogic {
    /// 집중이 끝난 뒤 알림·메뉴에서 고르면 시작하는 휴식 길이.
    static let restMinutes = 10
    static let restSeconds = TimeInterval(restMinutes * 60)

    /// 손으로 끝냈을 때 이 시간 미만이면 오조작으로 보고 기록하지 않는다.
    static let minimumRecordedSeconds: TimeInterval = 60

    /// 남은 초 → `MM:SS`. 음수는 `00:00`. 올림이라 마지막 1초가 남았을 때 `00:01` 로 보인다.
    static func remainingLabel(_ seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds.rounded(.up)))
        return String(format: "%02d:%02d", total / 60, total % 60)
    }

    /// 정한 집중 시간을 넘긴 초 → `+MM:SS`. 내림이라 넘긴 지 1초가 안 되면 `+00:00` 이다.
    /// 60분을 넘기면 분이 그대로 커진다(`+75:00`).
    static func overtimeLabel(_ seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds.rounded(.down)))
        return String(format: "+%02d:%02d", total / 60, total % 60)
    }

    /// 벽시계 시각 → `HH:mm` (24시간제).
    static func clockLabel(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "HH:mm"
        return formatter.string(from: date)
    }

    /// 끝난 구간 → `10:00-10:50`.
    static func rangeLabel(start: Date, end: Date) -> String {
        "\(clockLabel(start))-\(clockLabel(end))"
    }

    /// 아직 도는 구간 → `10:00-`. 종료 시각을 미리 적지 않아, 중간에 끊긴 세션이
    /// 하지 않은 시간을 주장하지 않는다. 끝나면 같은 키로 이 행을 덮어쓴다.
    static func openRangeLabel(start: Date) -> String {
        "\(clockLabel(start))-"
    }

    /// 구간 길이 → `50분`. 고른 길이가 아니라 실제 경과다.
    ///
    /// `시간` 칸과 같이 초를 잘라낸 분에서 재므로 `18:00-18:01` 인데 `2분` 이 되는 일이 없다.
    static func durationLabel(start: Date, end: Date) -> String {
        let minutes = (floorToMinute(end).timeIntervalSince(floorToMinute(start)) / 60).rounded()
        return "\(max(0, Int(minutes)))분"
    }

    private static func floorToMinute(_ date: Date) -> Date {
        date.addingTimeInterval(TimeInterval(-Calendar.current.component(.second, from: date)))
    }

    /// 집중 중 pane 에 한 번이라도 올라온 할 일을 모은다. 처음 본 순서를 지키고 겹치는 제목은 한 번만.
    ///
    /// 끝나는 순간의 스냅샷이 아니라 누적인 이유: 10:00~10:50 사이에 A 를 끝내 pane 에서 내려갔어도
    /// 그 시간에 A 를 붙잡고 있었던 건 사실이다.
    static func mergeTitles(_ seen: [String], with items: [PaneItem]) -> [String] {
        var result = seen
        for item in sortedByPlace(items) where !result.contains(item.title) {
            result.append(item.title)
        }
        return result
    }

    /// `할 일` 칸 문자열. 표 이스케이프는 `FocusSection` 한 곳에서만 한다.
    static func renderTodos(_ titles: [String]) -> String {
        titles.joined(separator: "<br>")
    }

    /// 창 번호 → pane 번호 순. pane 번호는 숫자로 비교한다 (`pane10` 이 `pane2` 앞에 오지 않게).
    private static func sortedByPlace(_ items: [PaneItem]) -> [PaneItem] {
        items.sorted { lhs, rhs in
            if lhs.windowId != rhs.windowId { return lhs.windowId < rhs.windowId }
            return (Int(lhs.paneId) ?? Int.max) < (Int(rhs.paneId) ?? Int.max)
        }
    }
}
