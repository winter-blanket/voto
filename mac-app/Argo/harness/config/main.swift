import Foundation

// 설정 파일 하네스 — ArgoConfig 읽기·쓰기.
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
let tmp = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("argo-config-\(UUID().uuidString)")
defer { try? FileManager.default.removeItem(at: tmp) }

// 경로
expect(ArgoConfig.fileURL(environment: [:]).path, "\(home)/.config/argo/config.json", "기본 경로")
expect(ArgoConfig.fileURL(environment: ["ARGO_CONFIG": "~/x/c.json"]).path, "\(home)/x/c.json", "ARGO_CONFIG ~ 펼침")
expect(ArgoConfig.fileURL(environment: ["ARGO_CONFIG": ""]).path, "\(home)/.config/argo/config.json", "빈 ARGO_CONFIG 는 무시")

// 해석
let parsed = ArgoConfig.parse(Data(#"{"vault":"~/notes","web":{"port":5001}}"#.utf8))
expect(parsed?.vault, "\(home)/notes", "vault ~ 펼침")
expect(ArgoConfig.parse(Data(#"{"vault":"  "}"#.utf8))?.vault, nil, "빈 vault 는 nil")
expect(ArgoConfig.parse(Data("[1]".utf8)) == nil, true, "최상위 배열은 nil")
expect(ArgoConfig.load(from: tmp.appendingPathComponent("none.json")), .empty, "파일 없으면 empty")

// 쓰기 — 폴더·파일이 없으면 만든다
let fresh = tmp.appendingPathComponent("a/b/config.json")
do {
    try ArgoConfig.saveVault("/data/v", to: fresh)
    let c = ArgoConfig.load(from: fresh)
    expect(c.vault, "/data/v", "새 파일 vault")
} catch { failures += 1; print("FAIL  새 파일 쓰기: \(error)") }

// 쓰기 — 모르는 키를 지킨다
let existing = tmp.appendingPathComponent("config.json")
do {
    try Data(#"{"vault":"/old","dailyRecurring":[{"title":"t","project":"p"}],"web":{"port":5001,"ngrokDomain":"x.dev"},"claudeConfigDirs":["~/.claude"]}"#.utf8).write(to: existing)
    try ArgoConfig.saveVault("/new/vault", to: existing)
    let obj = try JSONSerialization.jsonObject(with: Data(contentsOf: existing)) as! [String: Any]
    expect(obj["vault"] as? String, "/new/vault", "vault 교체")
    expect((obj["web"] as? [String: Any])?["port"] as? Int, 5001, "web.port 유지")
    expect((obj["web"] as? [String: Any])?["ngrokDomain"] as? String, "x.dev", "web.ngrokDomain 유지")
    expect(obj["claudeConfigDirs"] as? [String] ?? [], ["~/.claude"], "claudeConfigDirs 유지")
    expect(((obj["dailyRecurring"] as? [[String: Any]])?.first?["title"]) as? String, "t", "dailyRecurring 유지")
} catch { failures += 1; print("FAIL  기존 파일 쓰기: \(error)") }

// 폴더 판정
expect(ArgoConfig.isUsableVault(tmp.path), true, "있는 폴더")
expect(ArgoConfig.isUsableVault(existing.path), false, "파일은 폴더 아님")
expect(ArgoConfig.isUsableVault(nil), false, "nil")
expect(ArgoConfig.isUsableVault("/nope/\(UUID().uuidString)"), false, "없는 폴더")

if failures == 0 { print("✓ \(checks)개 통과") } else { print("✗ \(failures)/\(checks) 실패"); exit(1) }
