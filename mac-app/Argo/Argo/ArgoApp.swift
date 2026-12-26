import SwiftUI
import AppKit

@main
struct ArgoApp: App {
    @StateObject private var vault: VaultService
    @StateObject private var pomodoro: PomodoroService

    init() {
        WB.registerFonts()
        // 뽀모도로가 집중 중 pane 에 올라온 할 일을 모아야 해서 같은 vault 를 본다.
        let vault = VaultService()
        _vault = StateObject(wrappedValue: vault)
        _pomodoro = StateObject(wrappedValue: PomodoroService(vault: vault))
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(vault)
                .onAppear {
                    // 앱은 항상 밝은 테마로 쓴다. 기기가 어두운 모드여도 창·설정·메뉴바 메뉴가 모두 밝게 나온다.
                    // NSApp 은 App.init 시점에는 아직 없어서(nil → 크래시) 첫 창이 뜬 뒤에 정한다.
                    NSApp.appearance = NSAppearance(named: .aqua)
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
        }
    }
}
