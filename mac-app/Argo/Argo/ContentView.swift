import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var vault: VaultService
    @StateObject private var session = WindowSession()

    /// 신호등 줄(타이틀바) 높이. 이 띠의 정중앙에 창 번호를 얹는다.
    private let titleBarHeight: CGFloat = 28

    var body: some View {
        ZStack(alignment: .top) {
            // 배경을 창 전체(타이틀바 밑)까지 깔아, 위 신호등 줄과 콘텐츠가 같은 면이 되게 한다.
            WB.background

            // 신호등 줄 높이만큼 비워 내리고 그 아래에 pane들을 배치.
            VStack(spacing: 0) {
                Color.clear.frame(height: titleBarHeight)
                if vault.needsVaultSetup {
                    // 기록 폴더가 정해지지 않았거나 사라졌으면 pane 대신 폴더 고르기를 띄운다.
                    VaultSetupPrompt()
                } else {
                    HStack(alignment: .top, spacing: 0) {
                        ForEach(1...session.paneCount, id: \.self) { pane in
                            PaneColumnView(
                                windowNumber: session.windowNumber,
                                paneNumber: pane,
                                items: vault.items(forWindow: session.windowNumber, pane: pane),
                                subTasks: vault.subTasks(forWindow: session.windowNumber, pane: pane),
                                onCompleteSubTask: { task in
                                    vault.completeSubTask(task)
                                },
                                onComplete: { item in
                                    vault.completeItem(item)
                                },
                                onRemovePane: { item in
                                    vault.removePaneFromItem(item)
                                },
                                onDrop: { item, targetPane in
                                    vault.moveItem(item, toPane: String(targetPane))
                                },
                                onDuplicate: { item, targetPane in
                                    vault.duplicateItem(item, toPane: String(targetPane))
                                }
                            )
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: 32)
                    .fixedSize(horizontal: false, vertical: true)
                }
            }

            // 신호등 줄 정중앙에 창 번호 (ZStack .top → 가로 중앙, frame 높이로 세로 중앙).
            // 누르면 이 창만의 pane 개수를 고르는 메뉴가 열린다. 창마다 다르게 둘 수 있다.
            Menu {
                ForEach(PaneCountStore.range, id: \.self) { count in
                    Button {
                        session.paneCount = count
                    } label: {
                        // 현재 값에 체크가 붙는다.
                        if count == session.paneCount {
                            Label("Pane \(count)개", systemImage: "checkmark")
                        } else {
                            Text("Pane \(count)개")
                        }
                    }
                }
            } label: {
                Text("Window #\(session.windowNumber)")
                    .font(WB.captionStrong)
                    .foregroundStyle(WB.textSecondary)
            }
            // 기본 메뉴 버튼의 배경·화살표를 지워, 열기 전에는 그냥 텍스트로 보이게 한다.
            .menuStyle(.borderlessButton)
            .menuIndicator(.hidden)
            .fixedSize()
            .frame(height: titleBarHeight)
        }
        // 배경·오버레이가 타이틀바(신호등) 줄 밑까지 실제로 올라오게 한다.
        .ignoresSafeArea()
        .background(WindowAccessor(
            title: "Window #\(session.windowNumber)",
            onClose: { session.releaseNumber() }
        ))
    }
}

#Preview {
    ContentView()
        .environmentObject(VaultService())
        .frame(width: 1200)
}

/// 기록 폴더를 아직 고르지 않았을 때 pane 자리에 한 줄로 띄우는 안내.
private struct VaultSetupPrompt: View {
    @EnvironmentObject private var vault: VaultService

    var body: some View {
        HStack(spacing: 10) {
            Text(vault.config.vault == nil
                 ? "할 일을 읽어 올 기록 폴더를 골라 주세요."
                 : "기록 폴더를 찾을 수 없어요. 다시 골라 주세요.")
                .font(WB.caption)
                .foregroundStyle(WB.textPrimary)
            Button("폴더 선택…") {
                VaultFolderPicker.choose(for: vault)
            }
            .controlSize(.small)
        }
        .frame(maxWidth: .infinity, minHeight: 32)
    }
}
