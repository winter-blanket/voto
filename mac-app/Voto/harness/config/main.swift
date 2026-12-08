import Foundation

// 설정 파일 하네스 — VotoConfig 읽기·쓰기.
// 실행: ./harness/run.sh config

var failures = 0
var checks = 0

func expect<T: Equatable>(_ actual: T, _ expected: T, _ label: String) {
    checks += 1
    if actual != expected {
        failures += 1
        print("FAIL  \(label)\n        기대: \(expected)\n        실제: \(actual)")
    }
}

let home = NSHomeDirectory()
let tmp = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("voto-config-\(UUID().uuidString)")
defer { try? FileManager.default.removeItem(at: tmp) }

// 경로
expect(VotoConfig.fileURL(environment: [:]).path, "\(home)/.config/voto/config.json", "기본 경로")
expect(VotoConfig.fileURL(environment: ["VOTO_CONFIG": "~/x/c.json"]).path, "\(home)/x/c.json", "VOTO_CONFIG ~ 펼침")
expect(VotoConfig.fileURL(environment: ["VOTO_CONFIG": ""]).path, "\(home)/.config/voto/config.json", "빈 VOTO_CONFIG 는 무시")

// 해석
let parsed = VotoConfig.parse(Data(#"{"vault":"~/notes","workspaces":["회사","개인",3],"web":{"port":5001}}"#.utf8))
expect(parsed?.vault, "\(home)/notes", "vault ~ 펼침")
expect(parsed?.workspaces ?? [], ["회사", "개인"], "workspaces 문자열만")
expect(VotoConfig.parse(Data(#"{"vault":"  "}"#.utf8))?.vault, nil, "빈 vault 는 nil")
expect(VotoConfig.parse(Data("[1]".utf8)) == nil, true, "최상위 배열은 nil")
expect(VotoConfig.load(from: tmp.appendingPathComponent("none.json")), .empty, "파일 없으면 empty")

// 쓰기 — 폴더·파일이 없으면 만든다
let fresh = tmp.appendingPathComponent("a/b/config.json")
do {
    try VotoConfig.saveVault("/data/v", to: fresh)
    let c = VotoConfig.load(from: fresh)
    expect(c.vault, "/data/v", "새 파일 vault")
    expect(c.workspaces, [], "새 파일 workspaces 빈 배열")
} catch { failures += 1; print("FAIL  새 파일 쓰기: \(error)") }

// 쓰기 — 모르는 키를 지킨다
let existing = tmp.appendingPathComponent("config.json")
do {
    try Data(#"{"vault":"/old","workspaces":["개인"],"dailyRecurring":[{"title":"t","project":"p"}],"web":{"port":5001,"ngrokDomain":"x.dev"},"claudeConfigDirs":["~/.claude"]}"#.utf8).write(to: existing)
    try VotoConfig.saveVault("/new/vault", to: existing)
    let obj = try JSONSerialization.jsonObject(with: Data(contentsOf: existing)) as! [String: Any]
    expect(obj["vault"] as? String, "/new/vault", "vault 교체")
    expect(obj["workspaces"] as? [String] ?? [], ["개인"], "workspaces 유지")
    expect((obj["web"] as? [String: Any])?["port"] as? Int, 5001, "web.port 유지")
    expect((obj["web"] as? [String: Any])?["ngrokDomain"] as? String, "x.dev", "web.ngrokDomain 유지")
    expect(obj["claudeConfigDirs"] as? [String] ?? [], ["~/.claude"], "claudeConfigDirs 유지")
    expect(((obj["dailyRecurring"] as? [[String: Any]])?.first?["title"]) as? String, "t", "dailyRecurring 유지")
} catch { failures += 1; print("FAIL  기존 파일 쓰기: \(error)") }

// 폴더 판정
expect(VotoConfig.isUsableVault(tmp.path), true, "있는 폴더")
expect(VotoConfig.isUsableVault(existing.path), false, "파일은 폴더 아님")
expect(VotoConfig.isUsableVault(nil), false, "nil")
expect(VotoConfig.isUsableVault("/nope/\(UUID().uuidString)"), false, "없는 폴더")

// 소속 정렬 — 설정 순서 먼저, 나머지는 가나다순
let order = VotoConfig(vault: nil, workspaces: ["회사", "개인"])
expect(order.sortedWorkspaces(["하나", "개인", "가나", "회사", "개인"]), ["회사", "개인", "가나", "하나"], "소속 정렬")

if failures == 0 { print("✓ \(checks)개 통과") } else { print("✗ \(failures)/\(checks) 실패"); exit(1) }
