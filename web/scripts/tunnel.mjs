#!/usr/bin/env node
/*
 * `npm run tunnel` — 설정의 web.ngrokDomain(ngrok 고정 도메인)으로 web.port 를 밖에 연다.
 * 폰이 공유기 무선 격리 등으로 맥에 직접 못 닿을 때 쓴다. 도메인이 없으면 안내만 하고 끝낸다.
 */
import { spawn } from "node:child_process";
import { readWebConfig } from "./voto-config.mjs";

const { path, port, ngrokDomain } = readWebConfig();

if (!ngrokDomain) {
  console.error(
    `ngrok 고정 도메인이 설정되어 있지 않아요.\n` +
      `${path} 의 "web" 에 "ngrokDomain" 을 적어 주세요. 예: "web": { "port": ${port}, "ngrokDomain": "example.ngrok-free.app" }`,
  );
  process.exit(1);
}

const child = spawn("ngrok", ["http", `--url=${ngrokDomain}`, String(port), ...process.argv.slice(2)], {
  stdio: "inherit",
});
child.on("error", (error) => {
  console.error(
    error.code === "ENOENT" ? "ngrok 명령을 찾지 못했어요. 먼저 ngrok 을 설치해 주세요." : error.message,
  );
  process.exit(1);
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {});
child.on("exit", (code) => process.exit(code ?? 0));
