import SwiftUI
import AppKit

/// SwiftUI 뷰가 얹힌 NSWindow에 어두운 외형을 입히고 타이틀바를 투명화한다.
/// 신호등 줄 가운데에 보이는 "Window #N"은 네이티브 title(투명 타이틀바에선
/// 신호등 옆 좌측에 붙어 중앙 정렬이 안 됨)이 아니라 ContentView가 최상단 띠에
/// 얹는 SwiftUI 텍스트가 담당한다. 네이티브 title은 숨기되 Mission Control /
/// Window 메뉴 라벨용으로만 지정한다.
struct WindowAccessor: NSViewRepresentable {
    let title: String
    /// 이 창이 닫힐 때 한 번 불린다. 창 번호 반납이 여기에 걸린다 (`WindowSession` 주석 참고).
    let onClose: () -> Void

    /// 닫힘 알림 구독을 창 하나당 한 번만 걸어 두는 자리. `WindowAccessor` 는 값 타입이라
    /// 갱신될 때마다 새로 만들어지므로 구독 토큰을 여기 보관해야 중복 구독이 안 생긴다.
    final class Coordinator {
        var observer: NSObjectProtocol?
        var onClose: () -> Void = {}

        deinit {
            if let observer { NotificationCenter.default.removeObserver(observer) }
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> NSView {
        let view = NSView()
        let coordinator = context.coordinator
        DispatchQueue.main.async { [weak view] in configure(view?.window, coordinator) }
        return view
    }

    func updateNSView(_ nsView: NSView, context: Context) {
        let coordinator = context.coordinator
        DispatchQueue.main.async { [weak nsView] in configure(nsView?.window, coordinator) }
    }

    private func configure(_ window: NSWindow?, _ coordinator: Coordinator) {
        guard let window else { return }

        // 최신 클로저로 갈아 끼우고, 구독은 처음 한 번만 건다.
        coordinator.onClose = onClose
        if coordinator.observer == nil {
            coordinator.observer = NotificationCenter.default.addObserver(
                forName: NSWindow.willCloseNotification,
                object: window,
                queue: .main
            ) { [weak coordinator] _ in
                coordinator?.onClose()
            }
        }

        window.appearance = NSAppearance(named: .darkAqua)
        window.titleVisibility = .hidden
        // 콘텐츠(배경 + 상단 띠)를 타이틀바(신호등) 줄 밑까지 끌어올려 한 줄을 공유하게 한다.
        window.styleMask.insert(.fullSizeContentView)
        // 타이틀바 자체 배경 띠를 지워, 밑에 깔린 콘텐츠 배경이 그대로 비쳐 신호등 줄과
        // 콘텐츠가 이음매 없이 한 면이 되게 한다.
        window.titlebarAppearsTransparent = true
        if window.title != title { window.title = title }
    }
}
