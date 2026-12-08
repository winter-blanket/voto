import Foundation

struct TodoParser {
    /// 데일리 노트에서 `(#W paneP)` 태그(신규) 또는 `(pane P)` 태그(레거시, window#1로 취급)가 붙은
    /// 할 일을 파싱하여 PaneItem 배열로 반환
    /// 복수 토큰 지원: `(#1 pane1)(#2 pane3) 할 일 이름`
    static func parsePaneItems(from content: String) -> [PaneItem] {
        var items: [PaneItem] = []
        var currentParentName: String?
        var currentParentType: String?

        let lines = content.components(separatedBy: "\n")
        // 현행: "### [[이름]]" (voto/claude-plugin/skills/voto-notes/SKILL.md — 소속·유형 letter 접두사 없음)
        // 레거시: "### P | [[이름]]", "### 상 | P | [[이름]]" — 유형 letter·우선순위 태그 포함
        let headerPattern = /^### (?:(?:[상중하] \| )?([PAR]) \| )?\[\[(.+?)\]\]$/
        // 신 토큰 (#W paneP) 또는 구 토큰 (pane P) 이 1개 이상 연달아 붙은 블록 + 제목
        // pane과 숫자 사이 공백은 0~1칸 허용 (`pane2` / `pane 2` 모두 인식)
        let linePattern = /^- \[ \] (?:\(\+\d+\) )?((?:\(#\d+ pane ?\d+\)|\(pane \d+\))+)\s+(.+)$/
        let newTokenPattern = /\(#(\d+) pane ?(\d+)\)/
        let legacyTokenPattern = /\(pane (\d+)\)/

        for line in lines {
            let trimmed = line.trimmingCharacters(in: .whitespaces)

            if let match = trimmed.firstMatch(of: headerPattern) {
                // 유형 letter 가 없는 현행 형식은 PROJECT 로 본다.
                // para 아래에 project/ 만 남아 있어 모든 상위 항목이 프로젝트다.
                currentParentType = switch match.1.map(String.init) {
                    case "P", nil: "PROJECT"
                    case "A": "AREA"
                    case "R": "RESOURCE"
                    default: nil
                }
                currentParentName = String(match.2)
                continue
            }

            if let match = trimmed.firstMatch(of: linePattern) {
                let tagBlock = String(match.1)
                let title = String(match.2)

                for m in tagBlock.matches(of: newTokenPattern) {
                    items.append(PaneItem(
                        windowId: Int(m.1) ?? 1,
                        paneId: String(m.2),
                        title: title,
                        parentName: currentParentName,
                        parentType: currentParentType
                    ))
                }
                for m in tagBlock.matches(of: legacyTokenPattern) {
                    items.append(PaneItem(
                        windowId: 1,
                        paneId: String(m.1),
                        title: title,
                        parentName: currentParentName,
                        parentType: currentParentType
                    ))
                }
            }
        }

        return items
    }
}
