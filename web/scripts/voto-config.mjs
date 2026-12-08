/*
 * npm 스크립트(dev·start·tunnel)와 next.config.ts 가 기기별 설정에서 웹 설정만 꺼내 쓰는 작은 읽기 도구.
 * 앱 코드는 lib/voto-config.ts 를 쓴다 — 이 파일은 Node 가 TypeScript 를 바로 못 읽는 버전에서도
 * 돌아야 하는 자리(스크립트)용으로 같은 약속을 순수 JS 로 다시 읽는다.
 *
 * 설정 경로: 환경변수 VOTO_CONFIG, 없으면 ~/.config/voto/config.json.
 * web: { port: 5001, ngrokDomain: null } 이 기본값이다. 설정 파일이 없어도 기본값으로 돈다.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

export const DEFAULT_PORT = 5001;

/** `~`·`~/...` 를 홈 폴더로 펼친다. */
export function expandHome(path) {
  if (path === "~") return homedir();
  if (path.startsWith("~/")) return join(homedir(), path.slice(2));
  return isAbsolute(path) ? path : resolve(homedir(), path);
}

export function votoConfigPath() {
  return expandHome(process.env.VOTO_CONFIG || "~/.config/voto/config.json");
}

/**
 * 웹 설정을 읽는다. 파일이 없거나 깨졌으면 기본값.
 * @returns {{ path: string, found: boolean, port: number, ngrokDomain: string | null }}
 */
export function readWebConfig() {
  const path = votoConfigPath();
  let raw;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return { path, found: false, port: DEFAULT_PORT, ngrokDomain: null };
  }
  const web = raw && typeof raw.web === "object" && raw.web ? raw.web : {};
  const port = Number.isInteger(web.port) && web.port > 0 ? web.port : DEFAULT_PORT;
  const ngrokDomain = typeof web.ngrokDomain === "string" && web.ngrokDomain.trim() ? web.ngrokDomain.trim() : null;
  return { path, found: true, port, ngrokDomain };
}

/** 인자에 포트 지정(-p 3107 · --port 3107 · --port=3107)이 이미 있는가. */
export function hasPortArg(args) {
  return args.some((a) => a === "-p" || a === "--port" || a.startsWith("--port=") || /^-p\d+$/.test(a));
}
