import { readFile } from "node:fs/promises";
import { vaultPaths } from "./voto-config.ts";
import { tokenDays, tokenScale, type TokenDay, type TokenScale, type TokenUsageFile } from "./token-usage.ts";

/*
 * 토큰 기록 파일을 읽는 쪽. 서버 전용이라 클라이언트 컴포넌트에서 import 하지 않는다.
 */

/** 기록 파일 — 설정 파일의 기록 폴더(vault) 아래 `token-usage.json`. */
export const tokenUsageFile = (): string => vaultPaths().tokenUsageFile;

/**
 * 한 달치(YYYY-MM)와, 색 진하기를 매길 눈금을 돌려준다. 눈금은 그 달이 아니라 집계 시작일부터
 * 어제까지 전체 기록으로 만든다 — 달마다 기준이 바뀌면 같은 양이 달마다 다른 색이 된다.
 * 파일이 없으면 빈 달이다(아직 한 번도 계산하지 않은 상태).
 */
export async function readMonthlyTokens(
  month: string,
  yesterday: string,
): Promise<{ days: TokenDay[]; scale: TokenScale | null }> {
  try {
    const file = JSON.parse(await readFile(tokenUsageFile(), "utf8")) as TokenUsageFile;
    const all = tokenDays(file, yesterday);
    return {
      days: all.filter((d) => d.date.startsWith(month)),
      scale: tokenScale(all.map((d) => d.newTokens)),
    };
  } catch {
    return { days: [], scale: null };
  }
}
