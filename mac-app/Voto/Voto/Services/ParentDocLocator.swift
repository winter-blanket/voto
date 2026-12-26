import Foundation

/// 상위 항목(프로젝트) 문서의 위치를 찾아준다.
///
/// 문서는 기록 폴더의 `projects/<이름>.md` 에 있다. 하위 폴더에 정리해 둔 문서도 재귀로 찾는다.
struct ParentDocLocator {
    /// `<기록 폴더>/projects`
    let projectsPath: String

    /// `{상위 항목 이름}.md` 를 재귀 탐색해 경로를 돌려준다.
    func docPath(for parentName: String) -> String? {
        let fileName = "\(parentName).md"
        guard let enumerator = FileManager.default.enumerator(atPath: projectsPath) else { return nil }
        for case let relative as String in enumerator
        where (relative as NSString).lastPathComponent == fileName {
            return "\(projectsPath)/\(relative)"
        }
        return nil
    }
}
