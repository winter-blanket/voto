import Foundation

/// 기기마다 하나씩 두는 argo 설정 파일(`~/.config/argo/config.json`)을 읽고 쓴다.
///
/// 웹 앱·Claude 스킬과 같은 파일을 함께 본다. 앱이 읽는 키는 `vault`(기록 폴더)와 `claudeConfigDirs`·`terminalLayout`(하위 작업 연결), 쓰는 키는 `vault` 뿐이고,
/// 쓸 때는 앱이 모르는 키(`dailyRecurring`·`web` 등)를 그대로 둔다.
/// 환경 변수 `ARGO_CONFIG` 가 있으면 그 경로를 먼저 본다.
///
/// 기록 폴더 안 구조:
///   daily/YYYY-MM/YYYY-MM-DD.md, todo.md,
///   projects/<프로젝트>.md, archive/archived-todo.md
struct ArgoConfig: Equatable {
    /// `~` 를 펼친 기록 폴더 절대 경로. 설정 파일이 없거나 키가 비어 있으면 nil.
    var vault: String?
    /// `~` 를 펼친 Claude Code 설정 폴더들. 열린 대화(하위 작업 연결)를 찾는 데 쓴다. 키가 없으면 `~/.claude`.
    var claudeConfigDirs: [String] = []
    /// 웹 현황판 배치 파일(`.terminal-layout.json`)의 `~` 를 펼친 경로. 없으면 nil — 이름이 같은 대화만 연결한다.
    var terminalLayout: String?

    static let empty = ArgoConfig(vault: nil)

    /// 설정 파일 경로. `ARGO_CONFIG` 환경 변수가 우선이다.
    static func fileURL(environment: [String: String] = ProcessInfo.processInfo.environment) -> URL {
        if let custom = environment["ARGO_CONFIG"], !custom.isEmpty {
            return URL(fileURLWithPath: expandTilde(custom))
        }
        return URL(fileURLWithPath: expandTilde("~/.config/argo/config.json"))
    }

    /// 설정 파일을 읽는다. 파일이 없거나 JSON 이 깨졌으면 `.empty`.
    static func load(from url: URL = fileURL()) -> ArgoConfig {
        guard let data = try? Data(contentsOf: url) else { return .empty }
        return parse(data) ?? .empty
    }

    /// JSON 바이트를 해석한다. 최상위가 객체가 아니면 nil.
    static func parse(_ data: Data) -> ArgoConfig? {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        let rawVault = (object["vault"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let vault = rawVault.flatMap { $0.isEmpty ? nil : expandTilde($0) }
        let rawDirs = (object["claudeConfigDirs"] as? [String]) ?? ["~/.claude"]
        let dirs = rawDirs.map { expandTilde($0) }
        let rawLayout = (object["terminalLayout"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let layout = rawLayout.flatMap { $0.isEmpty ? nil : expandTilde($0) }
        return ArgoConfig(vault: vault, claudeConfigDirs: dirs, terminalLayout: layout)
    }

    /// `vault` 만 바꿔 쓴다. 나머지 키는 그대로 두고, 파일·폴더가 없으면 만든다.
    static func saveVault(_ path: String, to url: URL = fileURL()) throws {
        var object: [String: Any] = [:]
        if let data = try? Data(contentsOf: url),
           let existing = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            object = existing
        }
        object["vault"] = path

        try FileManager.default.createDirectory(
            at: url.deletingLastPathComponent(), withIntermediateDirectories: true
        )
        let data = try JSONSerialization.data(
            withJSONObject: object, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        )
        try data.write(to: url, options: .atomic)
    }

    /// `~` 또는 `~/…` 를 홈 폴더 경로로 펼친다. 그 밖의 경로는 그대로.
    static func expandTilde(_ path: String) -> String {
        (path as NSString).expandingTildeInPath
    }

    /// 기록 폴더로 쓸 수 있는지 — 실제로 있는 폴더여야 한다. 빈 폴더도 받는다(새 기기 첫 실행).
    static func isUsableVault(_ path: String?) -> Bool {
        guard let path else { return false }
        var isDir: ObjCBool = false
        return FileManager.default.fileExists(atPath: path, isDirectory: &isDir) && isDir.boolValue
    }
}
