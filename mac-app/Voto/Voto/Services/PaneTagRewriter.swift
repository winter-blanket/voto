import Foundation

/// 데일리 노트 라인의 `(#W paneP)` / 레거시 `(pane P)` 토큰을 다루는 순수 문자열 유틸.
/// 파일 I/O는 하지 않는다 — VaultService·CompletionService가 라인을 넘겨 사용한다.
enum PaneTagRewriter {
    /// 정규식 조각: 신·구 토큰이 1개 이상 연달아 붙은 블록.
    /// 신 토큰의 pane과 숫자 사이 공백은 0~1칸 허용 (`pane2` / `pane 2`).
    static let anyTagBlockPattern = #"(?:\(#\d+ pane ?\d+\)|\(pane \d+\))+"#

    static func token(windowId: Int, paneId: String) -> String {
        "(#\(windowId) pane\(paneId))"
    }

    /// 라인에 실제로 존재하는 대상 토큰 문자열을 반환(신 토큰 우선, window==1이면 레거시도 허용).
    static func sourceToken(in line: String, windowId: Int, paneId: String) -> String? {
        let new = token(windowId: windowId, paneId: paneId)
        if line.contains(new) { return new }
        // pane과 숫자 사이 공백이 낀 변형도 실제 존재하는 문자열 그대로 반환
        let spaced = "(#\(windowId) pane \(paneId))"
        if line.contains(spaced) { return spaced }
        if windowId == 1 {
            let legacy = "(pane \(paneId))"
            if line.contains(legacy) { return legacy }
        }
        return nil
    }

    /// from pane → to pane 로 이동(같은 window 유지, 신 문법으로 정규화).
    static func rewriteMove(_ line: String, windowId: Int, from: String, to: String) -> String {
        guard let src = sourceToken(in: line, windowId: windowId, paneId: from) else { return line }
        return line.replacingOccurrences(of: src, with: token(windowId: windowId, paneId: to))
    }

    /// 대상 pane 토큰을 source 토큰 뒤에 추가(이미 있으면 불변).
    static func rewriteDuplicate(_ line: String, windowId: Int, from: String, to: String) -> String {
        if sourceToken(in: line, windowId: windowId, paneId: to) != nil { return line }
        guard let src = sourceToken(in: line, windowId: windowId, paneId: from) else { return line }
        return line.replacingOccurrences(of: src, with: src + token(windowId: windowId, paneId: to))
    }

    /// 해당 window·pane 토큰만 제거하고 연속 공백을 1칸으로 정리.
    static func rewriteRemove(_ line: String, windowId: Int, paneId: String) -> String {
        guard let src = sourceToken(in: line, windowId: windowId, paneId: paneId) else { return line }
        var newLine = line.replacingOccurrences(of: src, with: "")
        while newLine.contains("  ") {
            newLine = newLine.replacingOccurrences(of: "  ", with: " ")
        }
        return newLine
    }
}
