import Foundation

struct PaneItem: Identifiable, Equatable {
    let id = UUID()
    let windowId: Int
    let paneId: String
    let title: String
    let parentName: String?
    let parentType: String?
    /// 상위 항목 문서가 놓인 워크스페이스(`개인`·`회사` 등). 파싱 뒤 VaultService 가 채운다.
    var workspace: String? = nil

    var typeCode: String? {
        switch parentType {
        case "PROJECT": "P"
        case "AREA": "A"
        case "RESOURCE": "R"
        default: nil
        }
    }
}
