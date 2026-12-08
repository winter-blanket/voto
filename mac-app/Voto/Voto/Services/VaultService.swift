import Foundation
import Combine

/// 오늘 데일리 노트를 2초마다 다시 읽어 pane 할 일을 내놓는다.
///
/// 기록 폴더(vault)는 `VotoConfig` 설정 파일에서 온다. 다시 읽을 때마다 설정도 함께 읽어,
/// 설정 화면에서 폴더를 바꾸거나 설정 파일을 손으로 고쳐도 앱을 다시 켜지 않고 다음 갱신에 반영된다.
class VaultService: ObservableObject {
    @Published var paneItems: [PaneItem] = []
    /// 마지막으로 읽은 설정. 소속 순서(`workspaces`)도 여기서 본다.
    @Published private(set) var config: VotoConfig = .empty
    /// 설정에 기록 폴더가 없거나 그 폴더가 없을 때 true. 화면이 폴더 고르기를 띄운다.
    @Published private(set) var needsVaultSetup = false

    private let configURL: URL
    private var timer: Timer?

    /// 쓸 수 있는 기록 폴더 경로. 설정이 비었거나 폴더가 없으면 nil.
    var vaultPath: String? {
        VotoConfig.isUsableVault(config.vault) ? config.vault : nil
    }

    init(configURL: URL = VotoConfig.fileURL()) {
        self.configURL = configURL
        loadItems()
        startWatching()
    }

    deinit {
        timer?.invalidate()
    }

    /// 기록 폴더를 바꿔 설정 파일에 쓰고 바로 다시 읽는다.
    func setVault(_ path: String) throws {
        try VotoConfig.saveVault(path, to: configURL)
        loadItems()
    }

    private func reloadConfig() {
        let latest = VotoConfig.load(from: configURL)
        if latest != config { config = latest }
        let missing = !VotoConfig.isUsableVault(latest.vault)
        if missing != needsVaultSetup { needsVaultSetup = missing }
    }

    func loadItems() {
        reloadConfig()
        guard let vaultPath, let dailyNotePath = todayDailyNotePath(),
              let content = try? String(contentsOfFile: dailyNotePath, encoding: .utf8) else {
            if !paneItems.isEmpty { paneItems = [] }
            return
        }
        let workspaces = ParentDocLocator(paraPath: "\(vaultPath)/para").workspaceMap()
        paneItems = TodoParser.parsePaneItems(from: content).map { item in
            var item = item
            item.workspace = item.parentName.flatMap { workspaces[$0] }
            return item
        }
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
        let service = CompletionService(
            vaultPath: vaultPath,
            fallbackWorkspace: config.workspaces.first ?? CompletionService.defaultWorkspace
        )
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
