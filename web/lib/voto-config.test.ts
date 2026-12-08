import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { claudeConfigDirs, expandHome, normalizeConfig, votoConfigState } from "./voto-config.ts";

test("expandHome: ~ 와 ~/ 를 홈으로, 상대 경로는 홈 기준으로 펼친다", () => {
  assert.equal(expandHome("~"), homedir());
  assert.equal(expandHome("~/voto-data"), join(homedir(), "voto-data"));
  assert.equal(expandHome("/abs/path"), "/abs/path");
  assert.equal(expandHome("rel"), join(homedir(), "rel"));
});

test("normalizeConfig: 기본값을 채운다", () => {
  const config = normalizeConfig({ vault: "~/data" });
  assert.deepEqual(config, {
    vault: join(homedir(), "data"),
    workspaces: [],
    web: { port: 5001, ngrokDomain: null },
    claudeConfigDirs: [join(homedir(), ".claude")],
  });
});

test("normalizeConfig: 값을 읽고 잘못된 값은 기본값으로 둔다", () => {
  const config = normalizeConfig({
    vault: "/Users/me/data",
    workspaces: ["개인", "회사", 3],
    web: { port: "80", ngrokDomain: "example.ngrok-free.app" },
    claudeConfigDirs: ["~/.claude-work", "~/.claude-work"],
  });
  assert.deepEqual(config?.workspaces, ["개인", "회사"]);
  assert.deepEqual(config?.web, { port: 5001, ngrokDomain: "example.ngrok-free.app" });
  assert.deepEqual(config?.claudeConfigDirs, [join(homedir(), ".claude-work")]);
});

test("normalizeConfig: vault 가 없으면 null", () => {
  assert.equal(normalizeConfig({}), null);
  assert.equal(normalizeConfig({ vault: " " }), null);
  assert.equal(normalizeConfig(null), null);
});

test("votoConfigState: 파일·기록 폴더가 없으면 까닭을 알려 준다", async () => {
  const dir = await mkdtemp(join(tmpdir(), "voto-config-"));
  const path = join(dir, "config.json");
  const before = { config: process.env.VOTO_CONFIG, claude: process.env.CLAUDE_CONFIG_DIR };
  process.env.VOTO_CONFIG = path;
  delete process.env.CLAUDE_CONFIG_DIR;
  try {
    assert.deepEqual(votoConfigState(), { ok: false, path, reason: "missing" });

    await writeFile(path, "{ 깨진", "utf8");
    assert.equal(votoConfigState().ok, false);

    const vault = join(dir, "vault");
    await writeFile(path, JSON.stringify({ vault, claudeConfigDirs: ["/x/.claude"] }), "utf8");
    assert.deepEqual(votoConfigState(), { ok: false, path, reason: "vault-missing", vault });
    // 기록 폴더가 없어도 터미널 현황판은 설정의 Claude 폴더를 쓴다.
    assert.deepEqual(claudeConfigDirs(), ["/x/.claude"]);

    await mkdir(vault);
    const state = votoConfigState();
    assert.equal(state.ok, true);

    process.env.CLAUDE_CONFIG_DIR = "/y/.claude";
    assert.deepEqual(claudeConfigDirs(), ["/y/.claude", "/x/.claude"]);
  } finally {
    if (before.config === undefined) delete process.env.VOTO_CONFIG;
    else process.env.VOTO_CONFIG = before.config;
    if (before.claude === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before.claude;
    await rm(dir, { recursive: true, force: true });
  }
});
