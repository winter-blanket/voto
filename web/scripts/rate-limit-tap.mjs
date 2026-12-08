#!/usr/bin/env node
/*
 * 상태 줄 래퍼. Claude Code 가 상태 줄 명령에 넘기는 JSON 에서 주간 사용률
 * (rate_limits.seven_day.used_percentage·resets_at)을 뽑아 기록하고, 받은 입력을 그대로
 * 원래 상태 줄 명령에 넘겨 그 출력을 돌려준다. 상태 줄 모양은 바뀌지 않는다.
 *
 * 설정: Claude Code settings.json 의 statusLine.command 를
 *   node <이 파일> [원래 상태 줄 명령]
 * 으로 바꾼다. 원래 명령을 적지 않으면 $CLAUDE_CONFIG_DIR/hud/omc-hud.mjs 가 있을 때 그것을 부르고,
 * 없으면 아무것도 그리지 않는다. Voto 설정 파일은 읽지 않는다 — 기록은 이 상태 줄을 띄운
 * Claude Code 설정 폴더에 쌓이고, scripts/token-usage.py 가 설정의 claudeConfigDirs 를 돌며 모아 읽는다.
 *
 * 기록: $CLAUDE_CONFIG_DIR/rate-limit-log.jsonl — 한 줄 {"t": epoch ms, "pct": 41.2, "resets": epoch s}.
 * 같은 주간 창(resets 가 같은) 안에서는 값이 마지막 줄보다 커질 때만 적는다 — 상태 줄은 몇 초마다
 * 돌고, 창마다 마지막 응답 시점이 달라 낡은 값(17 ↔ 18)이 번갈아 들어오는데, 한 창 안의 사용률은
 * 줄지 않으니 작은 값은 낡은 값이다. 여러 창이 동시에 적어도 한 줄짜리 append 라 섞이지 않는다. scripts/token-usage.py 가 이 기록으로 날마다 주간 한도의 몇 %를
 * 썼는지 계산한다.
 *
 * 기록이 실패해도 상태 줄은 그려야 하므로 기록 쪽 오류는 모두 삼킨다.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, closeSync, existsSync, fstatSync, openSync, readSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
const LOG = join(configDir, "rate-limit-log.jsonl");
const HUD = join(configDir, "hud", "omc-hud.mjs");

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const input = Buffer.concat(chunks);

function lastLine(path) {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const len = Math.min(size, 512);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, size - len);
    const lines = buf.toString("utf8").trim().split("\n");
    return lines[lines.length - 1];
  } finally {
    closeSync(fd);
  }
}

try {
  const week = JSON.parse(input.toString("utf8"))?.rate_limits?.seven_day;
  if (typeof week?.used_percentage === "number" && typeof week?.resets_at === "number") {
    let prev = null;
    if (existsSync(LOG)) {
      try {
        prev = JSON.parse(lastLine(LOG));
      } catch {}
    }
    if (!prev || prev.resets !== week.resets_at || week.used_percentage > prev.pct) {
      appendFileSync(LOG, JSON.stringify({ t: Date.now(), pct: week.used_percentage, resets: week.resets_at }) + "\n");
    }
  }
} catch {}

const wrapped = process.argv.slice(2).join(" ").trim();
const r = wrapped
  ? spawnSync(wrapped, { input, env: process.env, shell: true, maxBuffer: 1 << 20 })
  : existsSync(HUD)
    ? spawnSync(process.execPath, [HUD], { input, env: process.env, maxBuffer: 1 << 20 })
    : null;
if (r?.stdout) process.stdout.write(r.stdout);
