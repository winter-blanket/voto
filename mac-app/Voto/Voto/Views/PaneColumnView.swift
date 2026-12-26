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
            parentName: nil, parentType: nil
        )
    }
}
