import Foundation

struct PaneItem: Identifiable, Equatable {
    let id = UUID()
    let windowId: Int
    let paneId: String
    let title: String
    let parentName: String?
    let parentType: String?

    var typeCode: String? {
        switch parentType {
        case "PROJECT": "P"
        case "AREA": "A"
        case "RESOURCE": "R"
        default: nil
        }
    }
}
