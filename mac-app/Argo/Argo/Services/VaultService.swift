import Foundation
import Combine

/// 오늘 데일리 노트를 2초마다 다시 읽어 pane 할 일을 내놓는다.
///
/// 기록 폴더(vault)는 `ArgoConfig` 설정 파일에서 온다. 다시 읽을 때마다 설정도 함께 읽어,
/// 설정 화면에서 폴더를 바꾸거나 설정 파일을 손으로 고쳐도 앱을 다시 켜지 않고 다음 갱신에 반영된다.
class VaultService: ObservableObject {
    @Published var paneItems: [PaneItem] = []
    /// pane 의 할 일과 이름이 같은 Claude Code 대화가 제안한, 아직 안 한 하위 작업.
    @Published private(set) var subTasks: [SubTask] = []
    /// 마지막으로 읽은 설정.
    @Published private(set) var config: ArgoConfig = .empty
    /// 설정에 기록 폴더가 없거나 그 폴더가 없을 때 true. 화면이 폴더 고르기를 띄운다.
    @Published private(set) var needsVaultSetup = false

    private let configURL: URL
    private var timer: Timer?

    /// 쓸 수 있는 기록 폴더 경로. 설정이 비었거나 폴더가 없으면 nil.
    var vaultPath: String? {
        ArgoConfig.isUsableVault(config.vault) ? config.vault : nil
    }

    init(configURL: URL = ArgoConfig.fileURL()) {
        self.configURL = configURL
        loadItems()
        startWatching()
    }

    deinit {
        timer?.invalidate()
    }

    /// 기록 폴더를 바꿔 설정 파일에 쓰고 바로 다시 읽는다.
    func setVault(_ path: String) throws {
        try ArgoConfig.saveVault(path, to: configURL)
        loadItems()
    }

    private func reloadConfig() {
        let latest = ArgoConfig.load(from: configURL)
        if latest != config { config = latest }
        let missing = !ArgoConfig.isUsableVault(latest.vault)
        if missing != needsVaultSetup { needsVaultSetup = missing }
    }

    func loadItems() {
        reloadConfig()
        guard let vaultPath, let dailyNotePath = todayDailyNotePath(),
              let content = try? String(contentsOfFile: dailyNotePath, encoding: .utf8) else {
            if !paneItems.isEmpty { paneItems = [] }
            if !subTasks.isEmpty { subTasks = [] }
            return
        }
        paneItems = TodoParser.parsePaneItems(from: content)
        loadSubTasks(vaultPath: vaultPath)
    }

    private func subTaskFile(_ sessionId: String, vaultPath: String) -> String {
        "\(vaultPath)/subtasks/\(sessionId).md"
    }

    private func loadSubTasks(vaultPath: String) {
        // 하위 작업 파일이 하나도 없으면 대화 목록을 읽지 않는다.
        guard FileManager.default.fileExists(atPath: "\(vaultPath)/subtasks") else {
            if !subTasks.isEmpty { subTasks = [] }
            return
        }
        let sessions = SubTaskStore.readSessions(configDirs: config.claudeConfigDirs)
        let layout = config.terminalLayout
            .flatMap { FileManager.default.contents(atPath: $0) }
            .map(SubTaskStore.parseLayout) ?? [:]
        let latest = SubTaskStore.subTasks(for: paneItems, sessions: sessions, layout: layout) { sessionId in
            try? String(contentsOfFile: self.subTaskFile(sessionId, vaultPath: vaultPath), encoding: .utf8)
        }
        if latest != subTasks { subTasks = latest }
    }

    func subTasks(forWindow window: Int, pane: Int) -> [SubTask] {
        subTasks.filter { $0.windowId == window && $0.paneId == String(pane) }
    }

    /// 하위 작업 완료: 하위 작업 파일의 줄을 `[x] (HH:mm)` 으로 바꾸고, 오늘 데일리 노트의 그 할 일 밑에
    /// 하위 할 일로 남긴다(규격 §6.4). 할 일을 완료하는 것과는 별개다.
    func completeSubTask(_ task: SubTask) {
        guard let vaultPath else { return }
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm"
        let time = formatter.string(from: Date())

        let file = subTaskFile(task.sessionId, vaultPath: vaultPath)
        if let content = try? String(contentsOfFile: file, encoding: .utf8),
           let updated = SubTaskStore.markDone(task.text, in: content, time: time) {
            try? updated.write(toFile: file, atomically: true, encoding: .utf8)
        }
        if let path = todayDailyNotePath(),
           let note = try? String(contentsOfFile: path, encoding: .utf8),
           let updated = SubTaskStore.addChildLine(under: task.todoTitle, text: task.text, in: note) {
            try? updated.write(toFile: path, atomically: true, encoding: .utf8)
        }
        loadItems()
    }

    private func todayDailyNotePath() -> String? {
        guard let vaultPath else { return nil }
        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd"
        let today = formatter.string(from: LogicalDay.now())
        let month = String(today.prefix(7))
        return "\(vaultPath)/daily/\(month)/\(today).md"
    }

    private func startWatching() {
        timer = Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { [weak self] _ in
            self?.loadItems()
        }
    }

    func items(forWindow window: Int, pane: Int) -> [PaneItem] {
        paneItems.filter { $0.windowId == window && $0.paneId == String(pane) }
    }

    func completeItem(_ item: PaneItem) {
        guard let vaultPath else { return }
        let service = CompletionService(vaultPath: vaultPath)
        service.complete(item)
        loadItems()
    }

    func removePaneFromItem(_ item: PaneItem) {
        guard let path = todayDailyNotePath(),
              let content = try? String(contentsOfFile: path, encoding: .utf8) else { return }

        let lines = content.components(separatedBy: "\n")
        var result: [String] = []
        for line in lines {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.contains(item.title),
               PaneTagRewriter.sourceToken(in: line, windowId: item.windowId, paneId: item.paneId) != nil {
                result.append(PaneTagRewriter.rewriteRemove(line, windowId: item.windowId, paneId: item.paneId))
            } else {
                result.append(line)
            }
        }
        try? result.joined(separator: "\n").write(toFile: path, atomically: true, encoding: .utf8)
        loadItems()
    }

    func moveItem(_ item: PaneItem, toPane newPaneId: String) {
        guard item.paneId != newPaneId else { return }
        guard let path = todayDailyNotePath(),
              let content = try? String(contentsOfFile: path, encoding: .utf8) else { return }

        let lines = content.components(separatedBy: "\n")
        var result: [String] = []
        for line in lines {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.contains(item.title),
               PaneTagRewriter.sourceToken(in: line, windowId: item.windowId, paneId: item.paneId) != nil {
                result.append(PaneTagRewriter.rewriteMove(line, windowId: item.windowId, from: item.paneId, to: newPaneId))
            } else {
                result.append(line)
            }
        }
        try? result.joined(separator: "\n").write(toFile: path, atomically: true, encoding: .utf8)
        loadItems()
    }

    func duplicateItem(_ item: PaneItem, toPane newPaneId: String) {
        guard item.paneId != newPaneId else { return }
        guard let path = todayDailyNotePath(),
              let content = try? String(contentsOfFile: path, encoding: .utf8) else { return }

        let lines = content.components(separatedBy: "\n")
        var result: [String] = []
        for line in lines {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.contains(item.title),
               PaneTagRewriter.sourceToken(in: line, windowId: item.windowId, paneId: item.paneId) != nil {
                result.append(PaneTagRewriter.rewriteDuplicate(line, windowId: item.windowId, from: item.paneId, to: newPaneId))
            } else {
                result.append(line)
            }
        }
        try? result.joined(separator: "\n").write(toFile: path, atomically: true, encoding: .utf8)
        loadItems()
    }
}
