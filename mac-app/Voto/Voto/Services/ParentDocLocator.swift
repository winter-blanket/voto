import Foundation

/// 상위 항목(프로젝트) 문서의 위치와 소속 워크스페이스(`개인`·`회사` 등)를 찾아준다.
///
/// 워크스페이스는 문서 경로에만 있다 — 데일리 노트의 `### [[이름]]` 헤더는 이름만 들고 있어서,
/// 화면에 소속을 띄우려면 `para/` 를 뒤져 이름 → 워크스페이스를 되짚어야 한다.
/// 지금 `para/` 아래에는 `project/` 만 남았지만 예전 `area/`·`resource/` 문서도 계속 찾는다.
struct ParentDocLocator {
    let paraPath: String

    private static let roots = ["project", "area", "resource"]

    /// `{상위 항목 이름}.md` 를 재귀 탐색해 경로를 돌려준다. `archive/` 는 보지 않는다.
    func docPath(for parentName: String) -> String? {
        let fileName = "\(parentName).md"
        let fm = FileManager.default
        for root in Self.roots {
            let rootPath = "\(paraPath)/\(root)"
            guard let enumerator = fm.enumerator(atPath: rootPath) else { continue }
            for case let relative as String in enumerator
            where (relative as NSString).lastPathComponent == fileName {
                return "\(rootPath)/\(relative)"
            }
        }
        return nil
    }

    /// 상위 항목 하나의 워크스페이스. 문서를 못 찾거나 워크스페이스 폴더 밖에 있으면 nil.
    func workspace(for parentName: String) -> String? {
        guard let docPath = docPath(for: parentName) else { return nil }
        let comps = docPath.components(separatedBy: "/")
        guard let paraIdx = comps.lastIndex(of: "para"), paraIdx + 2 < comps.count else { return nil }
        let next = comps[paraIdx + 2]
        return next.hasSuffix(".md") ? nil : next
    }

    /// 상위 항목 이름 → 워크스페이스 지도.
    /// 화면 갱신처럼 여러 건의 소속이 한꺼번에 필요할 때, 항목마다 재귀 탐색하지 않으려고 쓴다.
    func workspaceMap() -> [String: String] {
        var map: [String: String] = [:]
        let fm = FileManager.default
        for root in Self.roots {
            let rootPath = "\(paraPath)/\(root)"
            guard let workspaces = try? fm.contentsOfDirectory(atPath: rootPath) else { continue }
            for ws in workspaces {
                let wsPath = "\(rootPath)/\(ws)"
                var isDir: ObjCBool = false
                guard fm.fileExists(atPath: wsPath, isDirectory: &isDir), isDir.boolValue else { continue }
                guard let files = try? fm.contentsOfDirectory(atPath: wsPath) else { continue }
                for file in files where file.hasSuffix(".md") {
                    map[String(file.dropLast(3))] = ws
                }
            }
        }
        return map
    }
}
