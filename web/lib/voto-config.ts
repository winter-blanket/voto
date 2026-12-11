import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

/*
 * 기기별 Voto 설정(`~/.config/voto/config.json`)을 읽는다. 서버 전용 — 클라이언트 컴포넌트에서 import 하지 않는다.
 * (`server-only` 패키지는 node --test·scripts 에서 이 파일을 불러야 해서 붙이지 않는다.)
 *
 * 설정 파일은 맥 앱·Claude 스킬과 함께 쓰는 약속이다. 경로는 환경변수 `VOTO_CONFIG` 가 있으면 그것,
 * 없으면 `~/.config/voto/config.json`. 키:
 *   vault             기록 폴더(절대 경로 또는 `~/...`). 아래 구조를 가진다.
 *                       daily/YYYY-MM/YYYY-MM-DD.md · para/todo.md · para/project/<소속>/*.md
 *                       para/archive/ · photos/YYYY-MM/ · token-usage.json
 *   workspaces        소속을 늘어놓는 순서 (string[])
 *   dailyRecurring    매일 넣는 할 일 — 웹은 쓰지 않는다
 *   web               { port: 5001, ngrokDomain: null } — scripts/voto-config.mjs 가 읽는다
 *   claudeConfigDirs  Claude Code 설정 폴더들 (기본 ["~/.claude"])
 *   calendarSync      업무 캘린더 → 구글 캘린더 주간 맞추기 — start-today 스킬만 읽는다
 *   devServers        start-today 가 함께 띄우는 다른 개발 서버들 — start-today 스킬만 읽는다
 *   modes, defaultMode  start-today 모드별로 건너뛸 단계 — start-today 스킬만 읽는다
 *
 * 매 호출마다 파일의 수정 시각만 확인하고, 바뀌었을 때만 다시 파싱한다 — 설정을 고치면 서버를
 * 다시 띄우지 않아도 다음 요청부터 따라온다.
 */
export type VotoConfig = {
  /** 펼친 절대 경로. */
  vault: string;
  workspaces: string[];
  web: { port: number; ngrokDomain: string | null };
  /** 펼친 절대 경로들. */
  claudeConfigDirs: string[];
};

export type VotoConfigState =
  | { ok: true; path: string; config: VotoConfig }
  | { ok: false; path: string; reason: "missing" | "invalid" | "no-vault" | "vault-missing"; vault?: string };

export const DEFAULT_PORT = 5001;
const DEFAULT_CLAUDE_DIRS = ["~/.claude"];

/** 설정 파일 경로. 환경변수 VOTO_CONFIG 가 우선이다. */
export function votoConfigPath(): string {
  return expandHome(process.env.VOTO_CONFIG || "~/.config/voto/config.json");
}

/** `~` · `~/...` 를 홈 폴더로 펼친다. 상대 경로는 홈 기준으로 본다 — 실행 폴더에 따라 달라지지 않게. */
export function expandHome(path: string): string {
  if (path === "~") return homedir();
  if (path.startsWith("~/")) return join(homedir(), path.slice(2));
  return isAbsolute(path) ? path : resolve(homedir(), path);
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : [];

/** JSON 객체를 설정으로 맞춘다. vault 가 없으면 null. 순수 함수라 테스트에서 바로 부른다. */
export function normalizeConfig(raw: unknown): VotoConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.vault !== "string" || obj.vault.trim() === "") return null;

  const web = (obj.web && typeof obj.web === "object" ? obj.web : {}) as Record<string, unknown>;
  const port = typeof web.port === "number" && Number.isInteger(web.port) && web.port > 0 ? web.port : DEFAULT_PORT;
  const ngrokDomain = typeof web.ngrokDomain === "string" && web.ngrokDomain.trim() ? web.ngrokDomain.trim() : null;

  const dirs = strings(obj.claudeConfigDirs);
  return {
    vault: expandHome(obj.vault.trim()),
    workspaces: strings(obj.workspaces).map((w) => w.trim()),
    web: { port, ngrokDomain },
    claudeConfigDirs: [...new Set((dirs.length > 0 ? dirs : DEFAULT_CLAUDE_DIRS).map(expandHome))],
  };
}

let cache: { path: string; mtimeMs: number; state: VotoConfigState } | null = null;

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** 설정을 읽은 결과. 없거나 깨졌으면 ok:false 와 까닭을 돌려준다 — 화면이 설정 안내를 띄우는 데 쓴다. */
export function votoConfigState(): VotoConfigState {
  const path = votoConfigPath();

  let mtimeMs: number;
  try {
    mtimeMs = statSync(path).mtimeMs;
  } catch {
    cache = null;
    return { ok: false, path, reason: "missing" };
  }

  let state: VotoConfigState;
  if (cache?.path === path && cache.mtimeMs === mtimeMs && cache.state.ok) {
    state = cache.state;
  } else {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return { ok: false, path, reason: "invalid" };
    }
    const config = normalizeConfig(raw);
    if (!config) return { ok: false, path, reason: "no-vault" };
    state = { ok: true, path, config };
    cache = { path, mtimeMs, state };
  }

  // 기록 폴더는 설정 파일과 따로 사라질 수 있어(외장 디스크 등) 캐시와 상관없이 매번 본다.
  if (state.ok && !isDirectory(state.config.vault)) {
    return { ok: false, path, reason: "vault-missing", vault: state.config.vault };
  }
  return state;
}

/** 설정이 없으면 null. */
export function readVotoConfig(): VotoConfig | null {
  const state = votoConfigState();
  return state.ok ? state.config : null;
}

/** 설정이 꼭 있어야 하는 곳에서 쓴다. 없으면 던진다. */
export function requireVotoConfig(): VotoConfig {
  const state = votoConfigState();
  if (!state.ok) throw new Error(`Voto 설정을 읽지 못했어요 (${state.reason}): ${state.path}`);
  return state.config;
}

/** 기록 폴더 아래 경로들. 설정이 없으면 던진다. */
export const vaultPaths = () => {
  const vault = requireVotoConfig().vault;
  return {
    vault,
    dailyDir: join(vault, "daily"),
    todoFile: join(vault, "para", "todo.md"),
    projectDir: join(vault, "para", "project"),
    photosDir: join(vault, "photos"),
    tokenUsageFile: join(vault, "token-usage.json"),
  };
};

/** 소속 순서. 설정이 없으면 빈 목록(가나다순만 남는다). */
export function workspaceOrder(): string[] {
  return readVotoConfig()?.workspaces ?? [];
}

/**
 * Claude Code 설정 폴더들 — 환경변수 CLAUDE_CONFIG_DIR 을 먼저, 그다음 설정의 claudeConfigDirs.
 * 터미널 현황판은 기록 폴더가 없어도 돌 수 있어, 설정이 없으면 기본값(~/.claude)을 쓴다.
 */
export function claudeConfigDirs(): string[] {
  const state = votoConfigState();
  let dirs: string[];
  if (state.ok) {
    dirs = state.config.claudeConfigDirs;
  } else {
    // 기록 폴더만 없는 경우에도 설정 파일의 폴더 목록은 살린다.
    try {
      dirs = normalizeConfig(JSON.parse(readFileSync(state.path, "utf8")))?.claudeConfigDirs ?? [];
    } catch {
      dirs = [];
    }
    if (dirs.length === 0) dirs = DEFAULT_CLAUDE_DIRS.map(expandHome);
  }
  const env = process.env.CLAUDE_CONFIG_DIR ? [expandHome(process.env.CLAUDE_CONFIG_DIR)] : [];
  return [...new Set([...env, ...dirs])];
}
