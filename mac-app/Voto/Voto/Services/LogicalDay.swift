import Foundation

/// 하루의 경계를 자정이 아니라 오전 5시로 잡는 논리적 '오늘' 계산기.
///
/// 데일리 노트 `오늘 일기` 표가 AM 05:00 ~ 다음날 AM 04:00으로 구성된 것과 일치한다.
/// 밤 늦게(자정~새벽 5시) 하는 작업을 여전히 '어제'의 하루로 취급해,
/// 데일리 노트의 할 일이 자정에 사라지지 않게 한다.
///
/// 예) 8/9 새벽 2시는 아직 8/8의 하루 → 8/8 데일리 노트를 읽고 쓴다.
enum LogicalDay {
    /// 하루가 시작하는 시(0~23). 데일리 노트 `오늘 일기` 표의 첫 행(AM 05:00)과 맞춘다.
    static let startHour = 5

    /// 논리적 '오늘'을 대표하는 시각. 실제 시각에서 하루 시작 시각만큼 빼므로,
    /// 05:00 이전이면 전날 날짜가 나온다. `yyyy-MM-dd`/`MM-dd` 등 날짜 포맷 용도로만 쓴다.
    static func now(_ reference: Date = Date()) -> Date {
        reference.addingTimeInterval(TimeInterval(-startHour * 3600))
    }
}
