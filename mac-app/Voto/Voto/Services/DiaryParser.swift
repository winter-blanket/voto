import Foundation

/// 데일리 노트의 `# 오늘 일기` 표(`시간 | 기록 | 할 일`)를 파싱한다.
struct DiaryParser {
    /// 이 표가 놓인 섹션의 제목.
    static let sectionTitle = "# 오늘 일기"

    /// `# 오늘 일기` 표에서 시(0~23) → `기록` 칸 내용을 뽑는다.
    static func parseRecords(from content: String) -> [Int: String] {
        var records: [Int: String] = [:]
        var inSection = false

        for line in content.components(separatedBy: "\n") {
            let trimmed = line.trimmingCharacters(in: .whitespaces)

            // h1 헤딩을 만나면 `# 오늘 일기` 섹션 진입/이탈을 갱신한다.
            if trimmed.hasPrefix("# ") {
                inSection = (trimmed == Self.sectionTitle)
                continue
            }

            guard inSection, trimmed.hasPrefix("|") else { continue }

            // "| AM 05:00 | 기록 | 할 일 |" → ["", "AM 05:00", "기록", "할 일", ""]
            let cells = trimmed
                .components(separatedBy: "|")
                .map { $0.trimmingCharacters(in: .whitespaces) }
            guard cells.count >= 3 else { continue }

            // 헤더행("시간")·구분행("--")은 시간 라벨 파싱에 실패해 자연히 걸러진다.
            guard let hour = hour(fromLabel: cells[1]) else { continue }
            records[hour] = cells[2]
        }

        return records
    }

    /// 특정 시(hour)의 `기록` 칸이 비어 있는지. 그 시간대 행 자체가 없으면 false(=알림 안 함).
    static func isRecordEmpty(hour: Int, in content: String) -> Bool {
        guard let value = parseRecords(from: content)[hour] else { return false }
        return value.trimmingCharacters(in: .whitespaces).isEmpty
    }

    /// `# 오늘 일기` 표의 열. 셀 인덱스(시간=1, 기록=2, 할 일=3)를 캡슐화한다.
    enum DiaryColumn {
        case record   // 기록 칸
        case todo     // 할 일 칸

        var cellIndex: Int {
            switch self {
            case .record: return 2
            case .todo: return 3
            }
        }
    }

    /// `# 오늘 일기` 표에서 `hour` 시 행의 `column` 칸에 `text`를 기록한 새 문자열을 만든다.
    /// 칸이 비어 있으면 그대로 채우고, 이미 내용이 있으면 `<br>`로 이어붙인다.
    /// `dedup`이 true면 같은 칸의 `<br>` 분절 중 동일 텍스트가 있을 때 아무 것도 하지 않는다.
    /// 대상 행이 없거나 결과가 원본과 같으면 nil(파일 미변경 신호).
    static func upsertCell(
        _ text: String,
        hour: Int,
        column: DiaryColumn,
        in content: String,
        dedup: Bool = false
    ) -> String? {
        let addition = sanitizeCell(text)
        guard !addition.isEmpty else { return nil }

        var lines = content.components(separatedBy: "\n")
        var inSection = false
        var changed = false

        for i in lines.indices {
            let trimmed = lines[i].trimmingCharacters(in: .whitespaces)

            if trimmed.hasPrefix("# ") {
                inSection = (trimmed == Self.sectionTitle)
                continue
            }

            guard inSection, trimmed.hasPrefix("|") else { continue }

            var cells = trimmed
                .components(separatedBy: "|")
                .map { $0.trimmingCharacters(in: .whitespaces) }
            // 표준 행: ["", 시간, 기록, 할 일, ""] → 대상 셀 인덱스가 있어야 한다.
            guard cells.count > column.cellIndex else { continue }
            guard Self.hour(fromLabel: cells[1]) == hour else { continue }

            let existing = cells[column.cellIndex]
            if dedup, existing.components(separatedBy: "<br>").contains(addition) {
                return nil
            }
            cells[column.cellIndex] = existing.isEmpty ? addition : "\(existing)<br>\(addition)"
            lines[i] = "| \(cells[1]) | \(cells[2]) | \(cells[3]) |"
            changed = true
            break
        }

        guard changed else { return nil }
        return lines.joined(separator: "\n")
    }

    /// 표 칸에 안전하게 넣도록 사용자 입력을 정리한다. 개행 → `<br>`, `|` → `\|`.
    static func sanitizeCell(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "|", with: "\\|")
            .replacingOccurrences(of: "\r\n", with: "<br>")
            .replacingOccurrences(of: "\n", with: "<br>")
            .replacingOccurrences(of: "\r", with: "<br>")
    }

    /// "AM 05:00" / "PM 11:00" 라벨 → 24시간제 시(0~23). 형식이 아니면 nil.
    static func hour(fromLabel label: String) -> Int? {
        guard let m = label.firstMatch(of: /^(AM|PM) (\d{1,2}):00$/) else { return nil }
        let period = String(m.1)
        guard let h12 = Int(m.2), (1...12).contains(h12) else { return nil }
        switch period {
        case "AM": return h12 == 12 ? 0 : h12          // AM 12:00 → 0시
        case "PM": return h12 == 12 ? 12 : h12 + 12    // PM 12:00 → 12시
        default: return nil
        }
    }
}
