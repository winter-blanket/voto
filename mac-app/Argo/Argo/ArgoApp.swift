import SwiftUI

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
