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
                      seen.insert(sessionId).inserted else { continue }
                let sessionName = (object["name"] as? String)?.trimmingCharacters(in: .whitespaces) ?? ""
                result.append(LiveSession(sessionId: sessionId, name: sessionName))
            }
        }
        return result
    }

    private static func isAlive(_ pid: Int32) -> Bool {
        kill(pid, 0) == 0 || errno == EPERM
    }

    // MARK: - 연결

    /// 웹 현황판 배치 파일에서 "window:pane" → sessionId 를 뽑는다.
    /// 모양: `{"windows":[{"number":1,"panes":2,"slots":["<sessionId>",null]}]}` (slots[pane-1]).
    static func parseLayout(_ data: Data) -> [String: String] {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let windows = object["windows"] as? [[String: Any]] else { return [:] }
        var result: [String: String] = [:]
        for window in windows {
            guard let number = window["number"] as? Int, let slots = window["slots"] as? [Any] else { continue }
            for (index, slot) in slots.enumerated() {
                if let sessionId = slot as? String, !sessionId.isEmpty {
                    result["\(number):\(index + 1)"] = sessionId
                }
            }
        }
        return result
    }

    /// pane 에 붙은 대화의 남은 하위 작업을 pane 별로 모은다.
    /// pane 에 붙은 대화 = ① 웹 배치(`layout`)가 그 칸에 놓은 대화 + ② 이름이 그 pane 할 일 제목과 같은 열린 대화.
    /// 하위 작업이 완료로 남을 할 일은 이름이 대화와 같은 할 일, 없으면 그 pane 의 첫 할 일이다.
    /// `readTasks` 는 sessionId → 파일 내용(없으면 nil).
    static func subTasks(
        for items: [PaneItem], sessions: [LiveSession], layout: [String: String] = [:],
        readTasks: (String) -> String?
    ) -> [SubTask] {
        var panes: [String: [PaneItem]] = [:]
        var order: [String] = []
        for item in items {
            let key = "\(item.windowId):\(item.paneId)"
            if panes[key] == nil { order.append(key) }
            panes[key, default: []].append(item)
        }

        var result: [SubTask] = []
        for key in order {
            let paneItems = panes[key] ?? []
            var paired: [LiveSession] = []
            func add(_ session: LiveSession) {
                if !paired.contains(where: { $0.sessionId == session.sessionId }) { paired.append(session) }
            }
            if let sessionId = layout[key], let session = sessions.first(where: { $0.sessionId == sessionId }) {
                add(session)
            }
            for item in paneItems {
                let title = item.title.trimmingCharacters(in: .whitespaces)
                sessions.filter { $0.name == title }.forEach(add)
            }

            for session in paired {
                guard let content = readTasks(session.sessionId) else { continue }
                let target = paneItems.first { $0.title.trimmingCharacters(in: .whitespaces) == session.name } ?? paneItems[0]
                for text in parseOpen(content) {
                    result.append(SubTask(
                        sessionId: session.sessionId, text: text, todoTitle: target.title,
                        windowId: target.windowId, paneId: target.paneId
                    ))
                }
            }
        }
        return result
    }
}
