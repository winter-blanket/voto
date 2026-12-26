import SwiftUI
import AppKit
import CoreText

/// 공용 디자인 시스템(Winter Blanket)의 토큰.
///
/// 값은 `mac-app/design-system/tokens.json` 에서 옮겼다(정본: winterblanket.css). 값을 바꾸려면 정본을 고치고
/// design-system/ 을 다시 복사한 뒤 아래 숫자를 tokens.json 과 맞춘다 — 색·글자·간격·모서리를 화면 코드에 직접 적지 않는다.
/// 밝은·어두운 모드는 기기 설정을 따른다.
enum WB {
    // MARK: 색

    /// 밝은 값과 어두운 값을 한 쌍으로 묶은 색. 모드가 바뀌면 저절로 따라간다.
    private static func color(light: NSColor, dark: NSColor) -> Color {
        Color(nsColor: NSColor(name: nil) { appearance in
            appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? dark : light
        })
    }

    private static func rgb(_ hex: UInt32, _ alpha: CGFloat = 1) -> NSColor {
        NSColor(
            srgbRed: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: alpha
        )
    }

    static let textPrimary = color(light: rgb(0x12141a), dark: rgb(0xffffff))
    static let textSecondary = color(light: rgb(0x363b47), dark: rgb(0xd5dae6))
    static let background = color(light: rgb(0xeef1f6), dark: rgb(0x0b0d14))
    static let surface = color(light: rgb(0xffffff), dark: rgb(0x171a24))
    static let divider = color(light: rgb(0x12141a, 0.12), dark: rgb(0xffffff, 0.16))
    /// 면: 주요 버튼·배지. 그 위의 글자는 반드시 `onPrimary`.
    static let primary = Color(nsColor: rgb(0xffd43b))
    static let onPrimary = Color(nsColor: rgb(0x2a1d00))
    static let textLink = color(light: rgb(0x5c4600), dark: rgb(0xffe17a))
    static let danger = color(light: rgb(0x9c1420), dark: rgb(0xffb0aa))
    static let fillSubtle = color(light: rgb(0x12141a, 0.09), dark: rgb(0xffffff, 0.13))
    static let fillSelected = color(light: rgb(0xffffff, 0.82), dark: rgb(0xffffff, 0.24))

    // MARK: 간격 (space-1 … space-8)

    enum Space {
        static let s1: CGFloat = 4
        static let s2: CGFloat = 8
        static let s3: CGFloat = 12
        static let s4: CGFloat = 16
        static let s5: CGFloat = 24
        static let s6: CGFloat = 32
    }

    // MARK: 모서리 (이름은 쓰는 곳)

    enum Radius {
        static let controlSm: CGFloat = 12
        static let card: CGFloat = 18
        /// 배지: 6 × radius-smooth
        static let badge: CGFloat = 6
        /// Compact Card: 안쪽 여백 4(`Space.s1`), 그 안의 Compact Button 은 12 − 4 = 8.
        static let compact: CGFloat = 12
        static let compactControl: CGFloat = 8
    }

    /// Compact 밀도(`is-compact`): 마우스·트랙패드가 있는 데스크탑 도구에서만 쓰는 촘촘한 크기. Button 높이, Icon Button 너비.
    static let compactControl: CGFloat = 32

    /// 정본의 Corner Smoothing 에 가장 가까운 SwiftUI 모서리(.continuous)로 깎은 모양.
    static func shape(_ radius: CGFloat) -> RoundedRectangle {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
    }

    // MARK: 글자 — Freesentation (body·label·caption). 앱 안에는 제목(Hahmlet)이 없어 번들하지 않았다.

    enum Weight { case regular, medium, semibold, bold }

    static func font(_ size: CGFloat, _ weight: Weight) -> Font {
        let name: String
        switch weight {
        case .regular: name = "Freesentation-4Regular"
        case .medium: name = "Freesentation-5Medium"
        case .semibold: name = "Freesentation-6SemiBold"
        case .bold: name = "Freesentation-7Bold"
        }
        return .custom(name, fixedSize: size)
    }

    /// body 17 / 400
    static let body = font(17, .regular)
    /// label 15 / 600
    static let label = font(15, .semibold)
    /// caption 13 / 500
    static let caption = font(13, .medium)
    /// caption 크기의 굵은 글자 (카드 제목처럼 좁은 칸에서 이름이 먼저 읽혀야 할 때)
    static let captionStrong = font(13, .semibold)

    /// 번들에 넣은 글꼴을 앱이 쓸 수 있게 등록한다. 앱 시작 때 한 번 부른다.
    static func registerFonts() {
        for name in ["Freesentation-Regular", "Freesentation-Medium", "Freesentation-SemiBold", "Freesentation-Bold"] {
            guard let url = Bundle.main.url(forResource: name, withExtension: "ttf") else { continue }
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
    }
}
