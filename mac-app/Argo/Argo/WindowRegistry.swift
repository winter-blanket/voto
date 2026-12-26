import Foundation
import Combine

/// 사용 중이 아닌 최소 번호를 할당/반납하는 순수 로직.
struct WindowNumberAllocator {
    private(set) var used: Set<Int> = []

    mutating func claim() -> Int {
        var n = 1
        while used.contains(n) { n += 1 }
        used.insert(n)
        return n
    }

    mutating func release(_ n: Int) {
        used.remove(n)
    }
}

/// 앱 전역 창 번호 발급소. 창 생성 시 최소 빈 번호를 할당, 닫힐 때 반납한다.
final class WindowRegistry: @unchecked Sendable {
    static let shared = WindowRegistry()
    private var allocator = WindowNumberAllocator()
    private let lock = NSLock()

    func claim() -> Int {
        lock.lock(); defer { lock.unlock() }
        return allocator.claim()
    }

    func release(_ n: Int) {
        lock.lock(); defer { lock.unlock() }
        allocator.release(n)
    }
}

/// 창 번호별 pane 개수의 저장·복원 규칙. UserDefaults 만 만지는 순수 로직이라
/// 창 수명과 무관하게 단독으로 검증할 수 있다.
///
/// 창별 값(`paneCount.window.N`)이 있으면 그것을, 없으면 전역 기본값(`paneCount`)을 쓴다.
/// 창을 닫아도 키는 남으므로 같은 번호로 다시 열면 그 창이 쓰던 개수가 그대로 돌아온다.
enum PaneCountStore {
    static let globalKey = "paneCount"
    static let range = 1...4
    static let fallback = 4

    static func key(window: Int) -> String { "\(globalKey).window.\(window)" }

    static func resolve(window: Int, in defaults: UserDefaults = .standard) -> Int {
        if let stored = defaults.object(forKey: key(window: window)) as? Int {
            return clamp(stored)
        }
        if let global = defaults.object(forKey: globalKey) as? Int {
            return clamp(global)
        }
        return fallback
    }

    static func persist(_ count: Int, window: Int, in defaults: UserDefaults = .standard) {
        defaults.set(clamp(count), forKey: key(window: window))
    }

    private static func clamp(_ n: Int) -> Int {
        min(max(n, range.lowerBound), range.upperBound)
    }
}

/// 창 하나의 수명에 묶이는 세션. ContentView의 @StateObject로 보관되어
/// 창이 열릴 때 번호를 받고 닫힐 때 반납한다.
///
/// 반납을 `deinit` 에만 맡기면 안 된다. `WindowGroup` 은 창을 닫아도 그 창의
/// `@StateObject` 를 바로 놓아주지 않아서 `deinit` 이 오지 않고, 번호가 물린 채
/// 남아 다음 창이 그 번호를 못 받는다 (닫았다 열 때마다 번호가 한 칸씩 올라간다).
/// 그래서 `ContentView` 가 NSWindow 의 닫힘 알림을 받아 `releaseNumber()` 를 부른다.
final class WindowSession: ObservableObject {
    let windowNumber: Int

    /// 닫힘 알림과 `deinit` 양쪽에서 불려도 한 번만 반납되게 한다. 두 번 반납하면
    /// 그 사이 같은 번호를 받아 간 다른 창의 번호까지 비워 버린다.
    private var didRelease = false

    /// 이 창이 보여 줄 pane 개수. 창마다 다르게 둘 수 있고, 바뀔 때마다 번호에 묶어 저장한다.
    @Published var paneCount: Int {
        didSet { PaneCountStore.persist(paneCount, window: windowNumber) }
    }

    init() {
        let number = WindowRegistry.shared.claim()
        windowNumber = number
        paneCount = PaneCountStore.resolve(window: number)
    }

    /// 번호를 발급소에 돌려준다. 여러 번 불러도 안전하다.
    func releaseNumber() {
        guard !didRelease else { return }
        didRelease = true
        WindowRegistry.shared.release(windowNumber)
    }

    deinit {
        releaseNumber()
    }
}
