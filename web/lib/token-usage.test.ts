import { test } from "node:test";
import assert from "node:assert/strict";
import { compactTokens, formatWeekly, modelLabel, tokenDays, tokenLevel, tokenScale, TOKEN_LEVELS, type TokenUsageFile } from "./token-usage.ts";

const m = (input: number, cacheWrite: number, cacheRead: number, output: number, usd: number) => ({
  calls: 1, input, cacheWrite, cacheRead, output, usd,
});

test("start ~ 어제 사이만 남기고, 신규 토큰은 캐시 읽기를 뺀 합이다", () => {
  const file: TokenUsageFile = {
    start: "2026-10-18",
    days: {
      "2026-10-17": { models: { "claude-opus-5-5": m(1, 1, 1, 1, 1) } },
      "2026-10-18": {
        models: { "claude-sonnet-5-5": m(10, 100, 5000, 20, 0.5), "claude-opus-5-5": m(1, 200, 9000, 30, 2) },
      },
      "2026-10-29": { models: { "claude-opus-5-5": m(1, 1, 1, 1, 1) } },
    },
  };
  file.days["2026-10-18"].weekly = { pct: 7, partial: true };
  const days = tokenDays(file, "2026-10-28");
  assert.deepEqual(days.map((d) => d.date), ["2026-10-18"]);
  assert.equal(days[0].newTokens, 361);
  assert.equal(days[0].cacheRead, 14000);
  assert.equal(days[0].usd, 2.5);
  assert.deepEqual(days[0].models.map((r) => r.model), ["claude-opus-5-5", "claude-sonnet-5-5"]);
  assert.deepEqual(days[0].weekly, { pct: 7, partial: true });
});

test("주간 한도 몫 표기", () => {
  assert.equal(formatWeekly({ pct: 7, partial: false }), "7%");
  assert.equal(formatWeekly({ pct: 2.5, partial: false }), "2.5%");
  assert.equal(formatWeekly({ pct: 7, partial: true }), "7% 이상");
});

test("짧은 토큰 표기", () => {
  assert.equal(compactTokens(950), "950");
  assert.equal(compactTokens(89_698), "90K");
  assert.equal(compactTokens(2_825_032), "2.8M");
  assert.equal(compactTokens(3_000_000), "3M");
  assert.equal(compactTokens(11_927_869), "12M");
});

test("모델 이름", () => {
  assert.equal(modelLabel("claude-opus-5-5"), "Opus 5.5");
  assert.equal(modelLabel("claude-opus-5"), "Opus 5");
  assert.equal(modelLabel("claude-haiku-4-5"), "Haiku 4.5");
  assert.equal(modelLabel("gpt-x"), "gpt-x");
});

test("로그 눈금으로 다섯 단계를 매긴다", () => {
  const scale = tokenScale([0, 100_000, 1_000_000, 10_000_000])!;
  assert.equal(scale.min, 100_000);
  assert.equal(scale.max, 10_000_000);
  assert.equal(scale.floors.length, TOKEN_LEVELS);
  assert.equal(tokenLevel(0, scale), 0);
  assert.equal(tokenLevel(100_000, scale), 1);
  assert.equal(tokenLevel(1_000_000, scale), 3);
  assert.equal(tokenLevel(10_000_000, scale), 5);
  assert.equal(tokenScale([0, 0]), null);
  assert.equal(tokenLevel(5, tokenScale([5])), TOKEN_LEVELS);
});
