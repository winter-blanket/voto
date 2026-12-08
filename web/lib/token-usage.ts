/*
 * Claude Code 토큰 기록의 모양과 순수 계산. 클라이언트·서버 양쪽에서 쓴다.
 * 원본은 기록 폴더의 token-usage.json 이고, scripts/token-usage.py 가 날마다 채운다(start-today 루틴).
 *
 * 토큰 수는 "신규 토큰"(입력 + 캐시 쓰기 + 출력)을 주 지표로 쓴다. 캐시 읽기는 매 턴 다시 보내는
 * 기존 맥락이라 같이 더하면 긴 세션일수록 수억 단위로 부풀어 하루 사용량이 읽히지 않는다 —
 * 그래서 따로 보여 준다. 비용은 캐시 읽기까지 모두 들어간 API 환산 금액이다.
 */

export type ModelUsage = {
  calls: number;
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
  usd: number;
};

/**
 * Max 요금제 7일 한도 중 그날 쓴 비율(%). 상태 줄 래퍼가 쌓은 기록에서 계산한다(2026-10-29 오후부터).
 * partial 이면 기록을 그날 중간에 켜서 그날 몫의 일부만 잡혔다 — 실제로는 pct 이상이다.
 */
export type WeeklyShare = { pct: number; partial: boolean };

export type TokenUsageFile = {
  /** 집계 시작일(YYYY-MM-DD) */
  start: string;
  days: Record<string, { models: Record<string, ModelUsage>; weekly?: WeeklyShare }>;
};

export type ModelDay = { model: string; newTokens: number; cacheRead: number; usd: number };

export type TokenDay = {
  /** YYYY-MM-DD */
  date: string;
  newTokens: number;
  cacheRead: number;
  usd: number;
  /** 비용이 큰 순 */
  models: ModelDay[];
  /** 주간 한도 몫. 기록이 없던 날은 null. */
  weekly: WeeklyShare | null;
};

export const newTokensOf = (m: ModelUsage) => m.input + m.cacheWrite + m.output;

/**
 * 파일에서 start ~ yesterday 사이의 날만 꺼낸다. 화면은 조회한 시점의 어제까지만 보여 준다 —
 * 오늘은 아직 끝나지 않아 값이 계속 바뀐다.
 */
export function tokenDays(file: TokenUsageFile, yesterday: string): TokenDay[] {
  return Object.entries(file.days)
    .filter(([date]) => date >= file.start && date <= yesterday)
    .map(([date, { models, weekly }]) => {
      const rows = Object.entries(models)
        .map(([model, m]) => ({ model, newTokens: newTokensOf(m), cacheRead: m.cacheRead, usd: m.usd }))
        .sort((a, b) => b.usd - a.usd);
      return {
        date,
        newTokens: rows.reduce((s, r) => s + r.newTokens, 0),
        cacheRead: rows.reduce((s, r) => s + r.cacheRead, 0),
        usd: rows.reduce((s, r) => s + r.usd, 0),
        models: rows,
        weekly: weekly ?? null,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 달력 칸처럼 좁은 자리용 짧은 표기: 880K, 2.8M, 12M. */
export function compactTokens(n: number): string {
  if (n >= 10_000_000) return `${Math.round(n / 1_000_000)}M`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

/** 주간 한도 몫 표기: 7%, 일부만 잡힌 날은 7% 이상. */
export function formatWeekly(w: WeeklyShare): string {
  const pct = `${Number.isInteger(w.pct) ? w.pct : w.pct.toFixed(1)}%`;
  return w.partial ? `${pct} 이상` : pct;
}

export function formatUsd(usd: number): string {
  return `$${usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** claude-opus-5-5 → Opus 5.5 */
export function modelLabel(model: string): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?$/.exec(model);
  if (!m) return model;
  const [, family, major, minor] = m;
  return `${family[0].toUpperCase()}${family.slice(1)} ${minor ? `${major}.${minor}` : major}`;
}

/*
 * 달력 칸의 색 진하기. 집계 시작일부터 어제까지 전체 기록의 최소~최대 신규 토큰을 로그 눈금으로
 * TOKEN_LEVELS 칸에 나눈다. 하루 사용량은 9만~1,200만처럼 백 배 넘게 벌어져, 고른 폭으로 자르면
 * 대부분의 날이 가장 옅은 칸에 몰린다 — 로그로 자르면 "평소보다 많이/적게" 가 색으로 갈린다.
 * 기록이 쌓이면 범위도 따라 넓어져 같은 날의 단계가 바뀔 수 있다.
 */
export const TOKEN_LEVELS = 5;

export type TokenScale = {
  min: number;
  max: number;
  /** 각 단계(1..TOKEN_LEVELS)가 시작하는 토큰 수. 길이 TOKEN_LEVELS, 첫 값은 min. */
  floors: number[];
};

/** 0 보다 큰 값들로 눈금을 만든다. 값이 없으면 null. */
export function tokenScale(values: number[]): TokenScale | null {
  const positive = values.filter((v) => v > 0);
  if (positive.length === 0) return null;
  const min = Math.min(...positive);
  const max = Math.max(...positive);
  const [lo, hi] = [Math.log(min), Math.log(max)];
  const floors = Array.from({ length: TOKEN_LEVELS }, (_, i) =>
    Math.round(Math.exp(lo + ((hi - lo) * i) / TOKEN_LEVELS)),
  );
  return { min, max, floors };
}

/** 0 이면 0(칸을 칠하지 않음), 아니면 1..TOKEN_LEVELS. 범위가 한 점이면 가장 진한 단계. */
export function tokenLevel(n: number, scale: TokenScale | null): number {
  if (n <= 0 || !scale) return 0;
  if (scale.min === scale.max) return TOKEN_LEVELS;
  let level = 1;
  for (let i = 1; i < scale.floors.length; i++) if (n >= scale.floors[i]) level = i + 1;
  return level;
}

/** 단계별 primary 불투명도 — 흰 칸 위에 얹어 흰색 → solid primary 로 이어진다. */
export function levelOpacity(level: number): number {
  return level / TOKEN_LEVELS;
}
