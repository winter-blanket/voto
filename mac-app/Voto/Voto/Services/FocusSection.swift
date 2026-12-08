import Foundation

/// 데일리 노트의 `# 오늘 집중` 표(`시간 | 구분 | 길이 | 할 일`)를 읽고 쓴다.
///
/// `DiaryParser`(`# 오늘 일기`)와 같은 층위의 형제다. 일기 표는 24행이 미리 깔린 고정 표라
/// 행을 찾아 칸만 채우지만, 집중 표는 세션이 생길 때마다 행이 늘어나 규칙이 다르다.
enum FocusSection {
    static let title = "# 오늘 집중"

    /// 새 섹션을 만들 때 까는 표 머리.
    static let headerLines = ["| 시간 | 구분 | 길이 | 할 일 |", "| -- | -- | -- | -- |"]

    enum Kind: String {
        case focus = "집중"
        case rest = "휴식"
    }

    /// 집중·휴식 한 구간. 시간순으로 쌓인다.
    struct Row: Equatable {
        let range: String   // "10:00-10:50", 진행 중이면 "10:00-"
        let kind: Kind
        let length: String  // "50분", 진행 중이면 ""
        let todos: String   // "A<br>B", 비어 있을 수 있다

        /// 행을 가리키는 키. 시작 시각과 구분이 같으면 같은 구간이다 —
        /// 집중이 끝나는 분과 휴식이 시작하는 분이 같아도 구분이 갈라 준다.
        var key: String { Self.key(start: String(range.prefix(5)), kind: kind) }

        static func key(start: String, kind: Kind) -> String { "\(start) \(kind.rawValue)" }
    }

    /// 섹션의 데이터 행을 위에서부터 읽는다. 섹션이 없으면 빈 배열.
    static func parseRows(from content: String) -> [Row] {
        let lines = content.components(separatedBy: "\n")
        guard let bounds = sectionBounds(in: lines) else { return [] }
        return lines[bounds].compactMap(row(of:))
    }

    /// 구간 한 줄을 반영한 새 문자열.
    ///
    /// - 섹션이 없으면 `# 오늘 일기` 바로 앞에 만든다. 일기 섹션도 없으면 파일 끝에 붙인다.
    /// - 같은 키의 행이 있으면 그 줄을 교체한다 (진행 중 → 끝남).
    /// - 없으면 표의 마지막 줄 뒤에 붙인다. 구간은 시간순으로 생기므로 정렬은 저절로 맞다.
    static func upsert(_ row: Row, in content: String) -> String {
        var lines = content.components(separatedBy: "\n")
        let rendered = render(row)

        guard let bounds = sectionBounds(in: lines) else {
            return insertNewSection(rendered, into: lines)
        }

        if let i = bounds.first(where: { Self.row(of: lines[$0])?.key == row.key }) {
            lines[i] = rendered
            return lines.joined(separator: "\n")
        }

        guard let lastTableLine = bounds.last(where: { isTableLine(lines[$0]) }) else {
            // 제목만 남고 표가 지워진 섹션이면 머리부터 다시 깐다.
            let at = bounds.lowerBound
            let blankAfterTitle = at < lines.count && lines[at].trimmingCharacters(in: .whitespaces).isEmpty
            lines.insert(contentsOf: (blankAfterTitle ? [] : [""]) + headerLines + [rendered],
                         at: blankAfterTitle ? at + 1 : at)
            return lines.joined(separator: "\n")
        }
        lines.insert(rendered, at: lastTableLine + 1)
        return lines.joined(separator: "\n")
    }

    /// 그 키의 행을 걷어낸 새 문자열. 1분도 못 채우고 끈 구간을 없던 일로 되돌릴 때 쓴다.
    /// 해당 행이 없으면 원문을 그대로 돌려준다(파일 미변경 신호).
    static func remove(key: String, in content: String) -> String {
        var lines = content.components(separatedBy: "\n")
        guard let bounds = sectionBounds(in: lines),
              let target = bounds.first(where: { row(of: lines[$0])?.key == key })
        else { return content }

        lines.remove(at: target)
        return lines.joined(separator: "\n")
    }

    // MARK: - 내부

    private static func render(_ row: Row) -> String {
        let cells = [row.range, row.kind.rawValue, row.length, row.todos].map(DiaryParser.sanitizeCell)
        return "| " + cells.joined(separator: " | ") + " |"
    }

    /// 섹션 제목 다음 줄부터 다음 h1 직전까지. 섹션이 없으면 nil.
    private static func sectionBounds(in lines: [String]) -> Range<Int>? {
        guard let start = lines.firstIndex(where: { $0.trimmingCharacters(in: .whitespaces) == title })
        else { return nil }

        let body = (start + 1)..<lines.count
        let end = body.first { lines[$0].trimmingCharacters(in: .whitespaces).hasPrefix("# ") } ?? lines.count
        return (start + 1)..<end
    }

    private static func isTableLine(_ line: String) -> Bool {
        line.trimmingCharacters(in: .whitespaces).hasPrefix("|")
    }

    /// 표의 데이터 행이면 Row. 머리행·구분행·표 아닌 줄은 nil.
    private static func row(of line: String) -> Row? {
        guard isTableLine(line) else { return nil }

        // "| 10:00-10:50 | 집중 | 50분 | A |" → ["", "10:00-10:50", "집중", "50분", "A", ""]
        // 할 일 제목의 `|` 는 `\|` 로 적혀 있으니 칸 경계로 보지 않는다.
        let cells = line
            .trimmingCharacters(in: .whitespaces)
            .replacingOccurrences(of: "\\|", with: "\u{0}")
            .components(separatedBy: "|")
            .map { $0.replacingOccurrences(of: "\u{0}", with: "\\|").trimmingCharacters(in: .whitespaces) }
        guard cells.count >= 5,
              cells[1].first?.isNumber == true,
              let kind = Kind(rawValue: cells[2])
        else { return nil }

        return Row(range: cells[1], kind: kind, length: cells[3], todos: cells[4])
    }

    /// 섹션을 통째로 새로 만들어 끼워 넣는다.
    private static func insertNewSection(_ renderedRow: String, into lines: [String]) -> String {
        var lines = lines
        let block = [title, ""] + headerLines + [renderedRow, ""]

        if let diary = lines.firstIndex(where: { $0.trimmingCharacters(in: .whitespaces) == DiaryParser.sectionTitle }) {
            lines.insert(contentsOf: block, at: diary)
            return lines.joined(separator: "\n")
        }

        // 일기 섹션이 없으면 파일 끝에. 끝의 빈 줄은 걷어내 섹션 사이 간격을 한 줄로 맞춘다.
        while lines.last?.trimmingCharacters(in: .whitespaces).isEmpty == true { lines.removeLast() }
        lines.append(contentsOf: [""] + block.dropLast())
        lines.append("")
        return lines.joined(separator: "\n")
    }
}
