import SwiftUI

struct PaneColumnView: View {
    let windowNumber: Int
    let paneNumber: Int
    let items: [PaneItem]
    var onComplete: ((PaneItem) -> Void)?
    var onRemovePane: ((PaneItem) -> Void)?
    var onDrop: ((PaneItem, Int) -> Void)?
    var onDuplicate: ((PaneItem, Int) -> Void)?

    @State private var isTargeted = false

    var body: some View {
        VStack(spacing: 2) {
            if items.isEmpty {
                Text("pane \(paneNumber)")
                    .font(WB.caption)
                    .foregroundStyle(WB.textSecondary.opacity(0.6))
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.vertical, 3)
            } else {
                ForEach(items) { item in
                    cardView(for: item)
                        .draggable(item.paneId + ":::" + item.title)
                }
            }
        }
        .padding(.horizontal, WB.Space.s1)
        .padding(.vertical, WB.Space.s1 / 2)
        .frame(maxWidth: .infinity)
        .background(isTargeted ? WB.primary.opacity(0.28) : Color.clear)
        .clipShape(WB.shape(WB.Radius.controlSm))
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
            Spacer()

            Text(item.title)
                .font(WB.captionStrong)
                .foregroundColor(WB.textPrimary)
                .lineLimit(1)

            Spacer()

            Button {
                onComplete?(item)
            } label: {
                Text("완료")
                    .font(WB.captionStrong)
                    .foregroundColor(WB.onPrimary)
                    .padding(.horizontal, WB.Space.s2)
                    .padding(.vertical, WB.Space.s1 / 2)
                    .background(WB.primary)
                    .clipShape(WB.shape(WB.Radius.badge))
            }
            .buttonStyle(.plain)
            .padding(.trailing, WB.Space.s1)

            Button {
                onRemovePane?(item)
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 9, weight: .bold))
                    .foregroundColor(WB.textPrimary)
                    .frame(width: 20, height: 20)
                    .background(WB.fillSubtle)
                    .clipShape(Circle())
            }
            .buttonStyle(.plain)
            .padding(.trailing, WB.Space.s2)
        }
        .frame(maxWidth: .infinity)
        .frame(height: 30)
        .background(WB.surface)
        .clipShape(WB.shape(WB.Radius.controlSm))
    }

    private func decode(_ payload: String) -> PaneItem? {
        let parts = payload.components(separatedBy: ":::")
        guard parts.count == 2 else { return nil }
        return PaneItem(
            windowId: windowNumber, paneId: parts[0], title: parts[1],
            parentName: nil, parentType: nil
        )
    }
}
