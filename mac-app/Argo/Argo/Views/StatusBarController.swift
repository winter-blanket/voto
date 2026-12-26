import AppKit
import Combine

/// 메뉴바의 시계 아이콘과 그 메뉴.
///
/// SwiftUI `MenuBarExtra` 가 아니라 `NSStatusItem` 을 쓴다. `MenuBarExtra` 는 라벨의 글자만 그려서
/// SF Symbol 아이콘과 남은 시간을 한 줄에 같이 둘 수 없다 — `Label` 의 아이콘도, `Text` 에 끼운
/// `Image` 도 버린다. `NSStatusItem` 버튼은 이미지와 제목을 따로 받아 나란히 그린다.
final class StatusBarController: NSObject, NSMenuDelegate {
    static let shared = StatusBarController()

    private var item: NSStatusItem?
    private var pomodoro: PomodoroService?
    private var watch: AnyCancellable?

    /// 앱 최초 표시 시 1회만. 중복 호출은 무시한다(멀티 윈도우 onAppear 대비).
    func install(_ pomodoro: PomodoroService) {
        guard item == nil else { return }
        self.pomodoro = pomodoro

        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        let image = NSImage(systemSymbolName: "clock", accessibilityDescription: "뽀모도로")
        image?.isTemplate = true
        item.button?.image = image
        item.button?.imagePosition = .imageLeading
        // 숫자 폭이 고정이라 1초마다 바뀌어도 메뉴바 아이콘들이 좌우로 흔들리지 않는다.
        item.button?.font = .monospacedDigitSystemFont(ofSize: NSFont.systemFontSize, weight: .regular)

        let menu = NSMenu()
        menu.delegate = self
        item.menu = menu
        self.item = item

        watch = pomodoro.$remaining
            .combineLatest(pomodoro.$state)
            .receive(on: RunLoop.main)
            .sink { [weak self] remaining, state in self?.render(remaining: remaining, state: state) }
    }

    /// 쉬고 있을 때(idle)는 아이콘만, 집중·휴식 중에는 아이콘 오른쪽에 남은 시간을 단다.
    /// 집중·휴식 시간을 넘겨 다음으로 넘어가지 않았으면 `+MM:SS` 로 넘긴 시간을 센다.
    /// 일시 정지 중에는 아이콘이 일시 정지 기호로 바뀌고 멈춘 남은 시간이 그대로 붙어 있다.
    private func render(remaining: TimeInterval, state: PomodoroState) {
        guard let button = item?.button else { return }
        switch state {
        case .idle:
            button.title = ""
        case .focusing, .paused, .resting:
            button.title = " " + PomodoroLogic.remainingLabel(remaining)
        case .overtime, .restOvertime:
            // 정한 집중·휴식 시간을 넘겼다. 남은 시간 대신 넘긴 시간을 센다.
            button.title = " " + PomodoroLogic.overtimeLabel(-remaining)
        }
        let symbol = Self.kind(of: state) == 3 ? "pause.circle" : "clock"
        if symbol != renderedSymbol {
            let image = NSImage(systemSymbolName: symbol, accessibilityDescription: "뽀모도로")
            image?.isTemplate = true
            button.image = image
            renderedSymbol = symbol
        }
        // 메뉴가 열린 채로도 따라오게 한다. 상태가 그대로면 남은 시간 줄만 고치고,
        // 바뀌었으면(집중 → 휴식) 항목을 다시 깐다.
        guard let menu = item?.menu else { return }
        if Self.kind(of: state) == renderedKind, let first = menu.items.first, !first.isEnabled {
            first.title = statusLine(state: state, remaining: remaining) ?? first.title
        } else {
            rebuild(menu)
        }
    }

    private var renderedKind: Int?
    private var renderedSymbol = "clock"

    private static func kind(of state: PomodoroState) -> Int {
        switch state {
        case .idle: 0
        case .focusing: 1
        case .resting: 2
        case .paused: 3
        case .overtime: 4
        case .restOvertime: 5
        }
    }

    private func statusLine(state: PomodoroState, remaining: TimeInterval) -> String? {
        switch state {
        case .idle: nil
        case .focusing: "집중 중 · \(PomodoroLogic.remainingLabel(remaining)) 남음"
        case .paused: "일시 정지 · \(PomodoroLogic.remainingLabel(remaining)) 남음"
        case .resting: "휴식 중 · \(PomodoroLogic.remainingLabel(remaining)) 남음"
        case .overtime: "집중 초과 · \(PomodoroLogic.overtimeLabel(-remaining))"
        case .restOvertime: "휴식 초과 · \(PomodoroLogic.overtimeLabel(-remaining))"
        }
    }

    // MARK: - 메뉴

    func menuNeedsUpdate(_ menu: NSMenu) {
        rebuild(menu)
    }

    private func rebuild(_ menu: NSMenu) {
        guard let pomodoro else { return }
        menu.removeAllItems()
        renderedKind = Self.kind(of: pomodoro.state)
        let line = statusLine(state: pomodoro.state, remaining: pomodoro.remaining) ?? ""

        switch pomodoro.state {
        case .idle:
            addFocusItems(to: menu)
        case .focusing:
            menu.addItem(label(line))
            menu.addItem(.separator())
            menu.addItem(action("일시 정지", #selector(pause)))
            menu.addItem(action("집중 끝내기", #selector(stop)))
        case .paused:
            menu.addItem(label(line))
            menu.addItem(.separator())
            menu.addItem(action("다시 시작", #selector(resume)))
            menu.addItem(action("집중 끝내기", #selector(stop)))
        case .overtime:
            menu.addItem(label(line))
            menu.addItem(.separator())
            menu.addItem(action("\(PomodoroLogic.restMinutes)분 휴식 시작", #selector(startRest)))
            menu.addItem(action("집중 끝내기", #selector(stop)))
        case .resting, .restOvertime:
            menu.addItem(label(line))
            menu.addItem(.separator())
            // 휴식을 건너뛰고 바로 다음 집중으로 들어가는 길.
            addFocusItems(to: menu)
            menu.addItem(.separator())
            menu.addItem(action("휴식 끝내기", #selector(stop)))
        }
    }

    private func addFocusItems(to menu: NSMenu) {
        for length in FocusLength.allCases {
            let item = action("\(length.label) 집중 시작", #selector(startFocus(_:)))
            item.tag = length.rawValue
            menu.addItem(item)
        }
    }

    private func label(_ title: String) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        item.isEnabled = false
        return item
    }

    private func action(_ title: String, _ selector: Selector) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: selector, keyEquivalent: "")
        item.target = self
        return item
    }

    @objc private func startFocus(_ sender: NSMenuItem) {
        guard let length = FocusLength(rawValue: sender.tag) else { return }
        pomodoro?.startFocus(length)
    }

    @objc private func pause() {
        pomodoro?.pause()
    }

    @objc private func resume() {
        pomodoro?.resume()
    }

    @objc private func startRest() {
        pomodoro?.startRest()
    }

    @objc private func stop() {
        pomodoro?.stop()
    }
}
