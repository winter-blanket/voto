/*
 * scripts/dev.mjs·start.mjs 가 함께 쓰는 실행기. 설정의 web.port 로 `next <command>` 를 띄운다.
 * `npm run dev -- -p 3107` 처럼 뒤에 붙인 인자는 그대로 넘기고, 거기 포트가 있으면 설정 포트보다 앞선다.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { hasPortArg, readWebConfig } from "./voto-config.mjs";

export function runNext(command) {
  const extra = process.argv.slice(2);
  const args = [command, ...(hasPortArg(extra) ? [] : ["-p", String(readWebConfig().port)]), ...extra];
  const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");

  const child = spawn(process.execPath, [nextBin, ...args], { stdio: "inherit" });
  // Ctrl+C 같은 신호는 같은 프로세스 그룹이라 자식도 함께 받는다 — 여기서는 끝나기만 기다린다.
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {});
  child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}
