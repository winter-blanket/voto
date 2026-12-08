import SwiftUI

struct PaneColumnView: View {
    let windowNumber: Int
    let paneNumber: Int
    let items: [PaneItem]
    /// 설정 `workspaces` 의 소속 순서. 소속 꼬리표 색을 고른다.
    var workspaceOrder: [String] = []
    var onComplete: ((PaneItem) -> Void)?
    var onRemovePane: ((PaneItem) -> Void)?
    var onDrop: ((PaneItem, Int) -> Void)?
    var onDuplicate: ((PaneItem, Int) -> Void)?

    @State private var isTargeted = false

    var body: some View {
        VStack(spacing: 2) {
            if items.isEmpty {
                Text("pane \(paneNumber)")
                    .font(.system(size: 9, weight: .medium))
                    .foregroundStyle(.quaternary)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.vertical, 3)
            } else {
                ForEach(items) { item in
                    cardView(for: item)
                        .draggable(item.paneId + ":::" + item.title)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .background(isTargeted ? Color.white.opacity(0.08) : Color.clear)
        .clipShape(RoundedRectangle(cornerRadius: 8))
        .dropDestination(for: String.self) { droppedItems, _ in
            guard let payload = droppedItems.first,
                  let item = decode(payload) else { return false }
            if NSEvent.modifierFlags.contains([.command, .shift]) {
                onDuplicate?(item, paneNumber)
            } else {
                onDrop?(item, paneNumber)
            }
            return true
        } isTargeted: { targeted in
            isTargeted = targeted
        }
    }

    private func cardView(for item: PaneItem) -> some View {
        HStack(spacing: 0) {
            if let workspace = item.workspace {
                Text(workspace)
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(Color(nsColor: NSColor(white: 0.15, alpha: 1.0)))
                    .padding(.horizontal, 5)
                    .frame(height: 26)
                    .background(Self.tagColor(for: workspace, order: workspaceOrder))
            }

            Spacer()

            Text(item.title)
                .font(.system(size: 12, weight: .semibold))
                .foregroundColor(Color(nsColor: NSColor(white: 0.15, alpha: 1.0)))
                .lineLimit(1)

            Spacer()

            Button {
                onComplete?(item)
            } label: {
                Text("완료")
                    .font(.system(size: 9, weight: .semibold))
                    .foregroundColor(.white)
                    .padding(.horizontal, 5)
                    .padding(.vertical, 2)
                    .background(Color(nsColor: NSColor(white: 0.15, alpha: 1.0)))
                    .clipShape(RoundedRectangle(cornerRadius: 3))
            }
            .buttonStyle(.plain)
            .padding(.trailing, 3)

            Button {
                onRemovePane?(item)
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 8, weight: .bold))
                    .foregroundColor(.white)
                    .frame(width: 16, height: 16)
                    .background(Color(nsColor: NSColor(white: 0.15, alpha: 1.0)))
                    .clipShape(Circle())
            }
            .buttonStyle(.plain)
            .padding(.trailing, 4)
        }
        .frame(maxWidth: .infinity)
        .frame(height: 26)
        .background(Color(nsColor: NSColor(red: 1.0, green: 0.99, blue: 0.94, alpha: 1.0)))
        .clipShape(RoundedRectangle(cornerRadius: 4))
    }

    private func decode(_ payload: String) -> PaneItem? {
        let parts = payload.components(separatedBy: ":::")
        guard parts.count == 2 else { return nil }
        return PaneItem(
            windowId: windowNumber, paneId: parts[0], title: parts[1],
            parentName: nil, parentType: nil, workspace: nil
        )
    }

    /// 소속 색은 설정 `workspaces` 에 적힌 순서대로 이 팔레트에서 하나씩 받는다.
    /// 팔레트보다 소속이 많으면 처음부터 다시 돈다. 설정에 없는 소속은 무채색이다.
    private static let palette: [Color] = [
        Color(red: 0.96, green: 0.82, blue: 0.35),   // 노랑
        Color(red: 0.47, green: 0.66, blue: 0.93),   // 하늘
        Color(red: 0.55, green: 0.75, blue: 0.45),   // 연두
        Color(red: 0.92, green: 0.72, blue: 0.38),   // 살구
        Color(red: 0.78, green: 0.60, blue: 0.86),   // 라벤더
        Color(red: 0.45, green: 0.78, blue: 0.76),   // 청록
        Color(red: 0.90, green: 0.60, blue: 0.60),   // 연분홍
    ]

    private static let neutral = Color(white: 0.75)

    static func tagColor(for workspace: String, order: [String]) -> Color {
        guard let index = order.firstIndex(of: workspace) else { return neutral }
        return palette[index % palette.count]
    }
}
