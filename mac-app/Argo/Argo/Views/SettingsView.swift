import SwiftUI
import AppKit

struct SettingsView: View {
    @EnvironmentObject private var vault: VaultService
    @AppStorage(PaneCountStore.globalKey) private var paneCount = PaneCountStore.fallback

    var body: some View {
        Form {
            Section {
                LabeledContent("기록 폴더") {
                    HStack(spacing: 8) {
                        Text(vault.config.vault.map(Self.displayPath) ?? "정하지 않음")
                            .foregroundStyle(vault.needsVaultSetup ? .red : .secondary)
                            .lineLimit(1)
                            .truncationMode(.middle)
                            .help(vault.config.vault ?? "")
                        Button("변경…") {
                            VaultFolderPicker.choose(for: vault)
                        }
                    }
                }

                Text("daily·para 폴더가 들어 있는 곳입니다. 설정 파일(~/.config/argo/config.json)에 저장됩니다.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            Section {
                Picker("새 창 Pane 개수", selection: $paneCount) {
                    ForEach(PaneCountStore.range, id: \.self) { count in
                        Text("\(count)").tag(count)
                    }
                }
                .pickerStyle(.segmented)

                Text("새로 여는 창에 적용됩니다. 이미 열린 창은 타이틀바의 Window #N 을 눌러 창마다 따로 정합니다.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
        .font(WB.caption)
        .frame(width: 420)
    }

    /// 홈 폴더 아래 경로는 `~/…` 로 줄여 보여 준다.
    private static func displayPath(_ path: String) -> String {
        (path as NSString).abbreviatingWithTildeInPath
    }
}

/// 기록 폴더를 고르는 패널. 설정 화면과 첫 실행 안내가 함께 쓴다.
enum VaultFolderPicker {
    @MainActor
    static func choose(for vault: VaultService) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = false
        panel.canCreateDirectories = true
        panel.prompt = "선택"
        panel.message = "daily·para 폴더가 들어 있는 기록 폴더를 고르세요."
        if let current = vault.config.vault {
            panel.directoryURL = URL(fileURLWithPath: current)
        }

        NSApp.activate(ignoringOtherApps: true)
        guard panel.runModal() == .OK, let url = panel.url else { return }

        do {
            try vault.setVault(url.path)
        } catch {
            let alert = NSAlert()
            alert.messageText = "기록 폴더를 저장하지 못했어요."
            alert.informativeText = error.localizedDescription
            alert.runModal()
        }
    }
}
