import Foundation

/// 기기마다 하나씩 두는 voto 설정 파일(`~/.config/voto/config.json`)을 읽고 쓴다.
///
/// 웹 앱·Claude 스킬과 같은 파일을 함께 본다. 앱이 쓰는 키는 `vault`(기록 폴더)와
/// `workspaces`(소속 순서) 둘뿐이고, 쓸 때는 앱이 모르는 키(`dailyRecurring`·`web` 등)를 그대로 둔다.
/// 환경 변수 `VOTO_CONFIG` 가 있으면 그 경로를 먼저 본다.
///
/// 기록 폴더 안 구조:
///   daily/YYYY-MM/YYYY-MM-DD.md, para/todo.md,
///   para/project/<소속>/<프로젝트>.md, para/archive/archived-todo.md
struct VotoConfig: Equatable {
    /// `~` 를 펼친 기록 폴더 절대 경로. 설정 파일이 없거나 키가 비어 있으면 nil.
    var vault: String?
    /// 소속 순서. 색·정렬이 이 순서를 따른다.
    var workspaces: [String]

    static let empty = VotoConfig(vault: nil, workspaces: [])

    /// 설정 파일 경로. `VOTO_CONFIG` 환경 변수가 우선이다.
    static func fileURL(environment: [String: String] = ProcessInfo.processInfo.environment) -> URL {
        if let custom = environment["VOTO_CONFIG"], !custom.isEmpty {
            return URL(fileURLWithPath: expandTilde(custom))
        }
        return URL(fileURLWithPath: expandTilde("~/.config/voto/config.json"))
    }

    /// 설정 파일을 읽는다. 파일이 없거나 JSON 이 깨졌으면 `.empty`.
    static func load(from url: URL = fileURL()) -> VotoConfig {
        guard let data = try? Data(contentsOf: url) else { return .empty }
        return parse(data) ?? .empty
    }

    /// JSON 바이트를 해석한다. 최상위가 객체가 아니면 nil.
    static func parse(_ data: Data) -> VotoConfig? {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        let rawVault = (object["vault"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let vault = rawVault.flatMap { $0.isEmpty ? nil : expandTilde($0) }
        let workspaces = (object["workspaces"] as? [Any])?.compactMap { $0 as? String } ?? []
        return VotoConfig(vault: vault, workspaces: workspaces)
    }

    /// `vault` 만 바꿔 쓴다. 나머지 키는 그대로 두고, 파일·폴더가 없으면 만든다.
    static func saveVault(_ path: String, to url: URL = fileURL()) throws {
        var object: [String: Any] = [:]
        if let data = try? Data(contentsOf: url),
           let existing = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            object = existing
        }
        object["vault"] = path
        if object["workspaces"] == nil { object["workspaces"] = [String]() }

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

    /// 소속 목록을 설정 순서대로, 설정에 없는 소속은 그 뒤에 가나다순으로 늘어놓는다.
    func sortedWorkspaces<S: Sequence>(_ names: S) -> [String] where S.Element == String {
        let unique = Array(Set(names))
        let listed = workspaces.filter { unique.contains($0) }
        let unlisted = unique.filter { !workspaces.contains($0) }
            .sorted { $0.compare($1, locale: Locale(identifier: "ko_KR")) == .orderedAscending }
        return listed + unlisted
    }
}
