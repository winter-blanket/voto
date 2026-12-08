import Foundation

struct CompletionService {
    /// 기록 폴더 루트(`VotoConfig.vault`). 아래에 `daily/`·`para/` 가 있다.
    let vaultPath: String
    /// 상위 항목의 소속을 못 짚을 때 아카이브 줄에 적을 소속. 보통 설정 `workspaces` 의 첫 값이다.
    var fallbackWorkspace: String = CompletionService.defaultWorkspace

    /// 설정에 소속이 하나도 없을 때 쓰는 기본 소속.
    static let defaultWorkspace = "개인"

    /// PARA 문서 루트.
    private var paraPath: String { "\(vaultPath)/para" }

    /// 오늘(논리적 날짜) 데일리 노트 경로.
    private var todayDailyNotePath: String {
        "\(vaultPath)/daily/\(todayFull.prefix(7))/\(todayFull).md"
    }

    /// 미룸 접두사 `(+N) `를 선택적으로 흡수하는 정규식 조각
    private static let deferPrefix = #"(?:\(\+\d+\) )?"#

    private var todayString: String {
        let formatter = DateFormatter()
        formatter.dateFormat = "MM-dd"
        return formatter.string(from: LogicalDay.now())
    }

    private var todayFull: String {
        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: LogicalDay.now())
    }

    /// 할 일 완료 처리: 데일리 노트·todo.md·상위 항목 문서·아카이브 네 곳을 각각 독립적으로 처리한다.
    /// 각 단계는 멱등(idempotent)하므로, 일부만 처리된 항목을 다시 완료해도 안전하게 나머지를 채운다.
    func complete(_ item: PaneItem) {
        let today = todayString

        // 1. 데일리 노트에서 완료 체크 + (+N)·pane 마커 제거
        markCompleteInDailyNote(title: item.title)

        // 2. todo.md에서 삭제
        removeFromTodoMd(title: item.title)

        // 3. 상위 항목 문서에서 완료 체크 + 완료일 표시
        if let parentName = item.parentName {
            markCompleteInParentDoc(parentName: parentName, title: item.title, date: today)
        }

        // 4. 아카이브에 추가 (이미 있으면 건너뜀)
        appendToArchive(item: item, date: today)

        // 5. 그 시점 날짜의 데일리 노트가 있으면 `# 오늘 일기` 표 현재 시간대 `할 일` 칸에 기록
        appendCompletedTodoToDiary(title: item.title)
    }

    // MARK: - todo.md

    private func removeFromTodoMd(title: String) {
        let path = "\(paraPath)/todo.md"
        guard let content = try? String(contentsOfFile: path, encoding: .utf8) else { return }

        let escaped = NSRegularExpression.escapedPattern(for: title)
        let pattern = "^- \\[ \\] \(Self.deferPrefix)\(escaped)$"

        let filtered = content.components(separatedBy: "\n").filter { line in
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            return trimmed.range(of: pattern, options: .regularExpression) == nil
        }
        try? filtered.joined(separator: "\n").write(toFile: path, atomically: true, encoding: .utf8)
    }

    // MARK: - 상위 항목 문서

    private func markCompleteInParentDoc(parentName: String, title: String, date: String) {
        guard let docPath = findParentDocPath(parentName: parentName) else { return }
        guard let content = try? String(contentsOfFile: docPath, encoding: .utf8) else { return }

        let escaped = NSRegularExpression.escapedPattern(for: title)
        let pattern = "^- \\[ \\] \(Self.deferPrefix)\(escaped)$"
        guard let regex = try? NSRegularExpression(pattern: pattern, options: .anchorsMatchLines) else { return }

        let range = NSRange(content.startIndex..., in: content)
        let template = NSRegularExpression.escapedTemplate(for: "- [x] (\(date)) \(title)")
        let newContent = regex.stringByReplacingMatches(in: content, range: range, withTemplate: template)

        try? newContent.write(toFile: docPath, atomically: true, encoding: .utf8)
    }

    private var locator: ParentDocLocator { ParentDocLocator(paraPath: paraPath) }

    private func findParentDocPath(parentName: String) -> String? {
        locator.docPath(for: parentName)
    }

    /// 워크스페이스를 못 짚으면 `fallbackWorkspace` 로 둔다 — 아카이브 줄에 빈 칸을 남기지 않으려는 기본값이다.
    private func workspace(forParent parentName: String) -> String {
        locator.workspace(for: parentName) ?? fallbackWorkspace
    }

    // MARK: - 데일리 노트

    private func markCompleteInDailyNote(title: String) {
        let path = todayDailyNotePath
        guard let content = try? String(contentsOfFile: path, encoding: .utf8) else { return }

        // `- [ ] (+N) (pane 1)(pane 2) 제목` 등 (+N)·pane 마커를 모두 흡수해 제거
        let escaped = NSRegularExpression.escapedPattern(for: title)
        let pattern = "^- \\[ \\] \(Self.deferPrefix)\(PaneTagRewriter.anyTagBlockPattern) \(escaped)$"
        guard let regex = try? NSRegularExpression(pattern: pattern, options: .anchorsMatchLines) else { return }

        let range = NSRange(content.startIndex..., in: content)
        let template = NSRegularExpression.escapedTemplate(for: "- [x] \(title)")
        let newContent = regex.stringByReplacingMatches(in: content, range: range, withTemplate: template)

        guard newContent != content else { return }
        try? newContent.write(toFile: path, atomically: true, encoding: .utf8)
    }

    // MARK: - 오늘 일기 표 (할 일 칸)

    /// 완료 시점 날짜의 데일리 노트가 존재하면 `# 오늘 일기` 표의 현재 시간대 `할 일` 칸에
    /// 완료된 할일 제목을 남긴다. 노트가 없으면 새로 만들지 않고 조용히 넘어간다.
    /// 날짜는 논리적 날짜(`LogicalDay`), 시는 벽시계 현재 시로 잡는다.
    private func appendCompletedTodoToDiary(title: String) {
        let path = todayDailyNotePath
        guard let content = try? String(contentsOfFile: path, encoding: .utf8) else { return }

        let hour = Calendar.current.component(.hour, from: Date())
        guard let newContent = DiaryParser.upsertCell(
            title, hour: hour, column: .todo, in: content, dedup: true
        ) else { return }

        try? newContent.write(toFile: path, atomically: true, encoding: .utf8)
    }

    // MARK: - 아카이브

    private func appendToArchive(item: PaneItem, date: String) {
        let path = "\(paraPath)/archive/archived-todo.md"
        var content = (try? String(contentsOfFile: path, encoding: .utf8)) ?? ""

        let typeCode = item.typeCode ?? "?"
        let parentName = item.parentName ?? "미분류"
        let ws = item.parentName.map { workspace(forParent: $0) } ?? fallbackWorkspace

        // 이미 아카이브된 항목이면 중복 추가하지 않음 (단계 독립화에 따른 멱등 보장)
        let alreadyArchived = content.components(separatedBy: "\n").contains { line in
            line.hasSuffix(") \(item.title)") && line.contains("(\(parentName))")
        }
        guard !alreadyArchived else { return }

        let todayHeader = "# \(todayFull)"
        let entry = "- (\(date))(\(typeCode))(\(parentName))(\(ws)) \(item.title)"

        if content.contains(todayHeader) {
            content = content.replacingOccurrences(
                of: todayHeader,
                with: "\(todayHeader)\n\(entry)"
            )
        } else {
            if !content.hasSuffix("\n") && !content.isEmpty {
                content += "\n"
            }
            content += "\(todayHeader)\n\(entry)\n"
        }

        try? content.write(toFile: path, atomically: true, encoding: .utf8)
    }
}
