import SwiftUI
import AppKit

@main
struct ArgoApp: App {
    @StateObject private var vault: VaultService
    @StateObject private var pomodoro: PomodoroService

    init() {
        WB.registerFonts()
        // 앱은 항상 밝은 테마로 쓴다. 기기가 어두운 모드여도 창·설정·메뉴바 메뉴가 모두 밝게 나온다.
        // 첫 창이 그려지기 전에 정해야 어두운 모드로 한 번 그려졌다가 바뀌는 깜빡임이 없다.
        // `NSApp` 은 App.init 시점에 nil 이라 크래시하므로 `NSApplication.shared` 로 만들어 쓴다.
        NSApplication.shared.appearance = NSAppearance(named: .aqua)
        // 뽀모도로가 집중 중 pane 에 올라온 할 일을 모아야 해서 같은 vault 를 본다.
        let vault = VaultService()
        _vault = StateObject(wrappedValue: vault)
        _pomodoro = StateObject(wrappedValue: PomodoroService(vault: vault))
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(vault)
                .preferredColorScheme(.light)
                .onAppear {
                    pomodoro.start()
                    // 창을 다 닫아도 앱이 살아 있어 메뉴바만으로 계속 쓸 수 있다.
                    StatusBarController.shared.install(pomodoro)
                }
        }
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: 1440, height: 82)
        .windowResizability(.contentSize)

        Settings {
            SettingsView()
                .environmentObject(vault)
                .preferredColorScheme(.light)
        }
    }
}
