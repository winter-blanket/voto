import Foundation

/// 대화(Claude Code 세션)가 제안한 후속 작업 하나. 규격은 `argo-notes` SKILL.md §6.
struct SubTask: Identifiable, Equatable {
    let sessionId: String
    let text: String
    /// 이 하위 작업을 보여 주는 pane 의 할 일 제목·자리.
    let todoTitle: String
    let windowId: Int
    let paneId: String

    var id: String { "\(sessionId)|\(text)" }
}

/// 열려 있는 Claude Code 대화 하나 — `<설정 폴더>/sessions/<pid>.json` 에서 읽는다.
struct LiveSession: Equatable {
    let sessionId: String
    let name: String
}

/// 하위 작업 파일(`subtasks/<sessionId>.md`)·대화 목록을 읽고 고치는 순수에 가까운 로직.
enum SubTaskStore {
    private static let openPrefix = "- [ ] "
    private static let donePrefix = "- [x] "

    // MARK: - 파일 내용

    /// 아직 안 한(`- [ ]`) 하위 작업 내용을 파일 순서대로.
    static func parseOpen(_ content: String) -> [String] {
        content.components(separatedBy: "\n").compactMap { line in
            guard line.hasPrefix(openPrefix) else { return nil }
            let text = String(line.dropFirst(openPrefix.count)).trimmingCharacters(in: .whitespaces)
            return text.isEmpty ? nil : text
        }
    }

    /// `- [ ] 내용` 줄을 `- [x] (HH:mm) 내용` 으로 바꾼다. 해당 줄이 없으면 nil.
    static func markDone(_ text: String, in content: String, time: String) -> String? {
        var lines = content.components(separatedBy: "\n")
        guard let index = lines.firstIndex(where: {
            $0.hasPrefix(openPrefix) && $0.dropFirst(openPrefix.count).trimmingCharacters(in: .whitespaces) == text
        }) else { return nil }
        lines[index] = "\(donePrefix)(\(time)) \(text)"
        return lines.joined(separator: "\n")
    }

    // MARK: - 데일리 노트

    /// 데일리 노트에서 `title` 할 일 줄(태그·미룸 접두사가 붙어 있어도 된다) 바로 아래에
    /// 하위 할 일 `  - [x] 내용` 을 넣는다. 이미 같은 줄이 있거나 할 일 줄이 없으면 nil.
    static func addChildLine(under title: String, text: String, in content: String) -> String? {
        var lines = content.components(separatedBy: "\n")
        guard let parent = lines.firstIndex(where: { isTodoLine($0, titled: title) }) else { return nil }

        let child = "  \(donePrefix)\(text)"
        // 이미 붙은 하위 할 일들(들여쓴 줄)을 건너뛴 자리에 넣는다.
        var insertAt = parent + 1
        while insertAt < lines.count, lines[insertAt].hasPrefix("  ") || lines[insertAt].hasPrefix("\t") {
            if lines[insertAt].trimmingCharacters(in: .whitespaces) == child.trimmingCharacters(in: .whitespaces) {
                return nil
            }
            insertAt += 1
        }
        lines.insert(child, at: insertAt)
        return lines.joined(separator: "\n")
    }

    /// `- [ ] (+N) (#W paneP)… 제목` 모양의 줄이 이 제목의 할 일인지.
    private static func isTodoLine(_ line: String, titled title: String) -> Bool {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        guard trimmed.hasPrefix("- [ ] ") else { return false }
        let escaped = NSRegularExpression.escapedPattern(for: title)
        let pattern = "^- \\[ \\] (?:\\(\\+\\d+\\) )?(?:\(PaneTagRewriter.anyTagBlockPattern) )?\(escaped)$"
        return trimmed.range(of: pattern, options: .regularExpression) != nil
    }

    // MARK: - 대화 목록

    /// 설정 폴더들에서 열린 대화를 읽는다. 죽은 pid 의 파일은 거른다.
    static func readSessions(configDirs: [String], fileManager: FileManager = .default) -> [LiveSession] {
        var seen = Set<String>()
        var result: [LiveSession] = []
        for dir in configDirs {
            let folder = "\(dir)/sessions"
            guard let names = try? fileManager.contentsOfDirectory(atPath: folder) else { continue }
            for name in names where name.hasSuffix(".json") {
                guard let pid = Int32(name.dropLast(5)), isAlive(pid),
                      let data = fileManager.contents(atPath: "\(folder)/\(name)"),
                      let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let sessionId = object["sessionId"] as? String,
                      let sessionName = (object["name"] as? String)?.trimmingCharacters(in: .whitespaces),
                      !sessionName.isEmpty, seen.insert(sessionId).inserted else { continue }
                result.append(LiveSession(sessionId: sessionId, name: sessionName))
            }
        }
        return result
    }

    private static func isAlive(_ pid: Int32) -> Bool {
        kill(pid, 0) == 0 || errno == EPERM
    }

    // MARK: - 연결

    /// pane 의 할 일과 열린 대화를 이름으로 짝지어, 그 대화의 남은 하위 작업을 pane 별로 모은다.
    /// `readTasks` 는 sessionId → 파일 내용(없으면 nil).
    static func subTasks(
        for items: [PaneItem], sessions: [LiveSession], readTasks: (String) -> String?
    ) -> [SubTask] {
        var result: [SubTask] = []
        var shown = Set<String>()
        for item in items {
            let title = item.title.trimmingCharacters(in: .whitespaces)
            for session in sessions where session.name == title {
                guard let content = readTasks(session.sessionId) else { continue }
                for text in parseOpen(content) where shown.insert("\(item.windowId):\(item.paneId)|\(session.sessionId)|\(text)").inserted {
                    result.append(SubTask(
                        sessionId: session.sessionId, text: text, todoTitle: item.title,
                        windowId: item.windowId, paneId: item.paneId
                    ))
                }
            }
        }
        return result
    }
}
