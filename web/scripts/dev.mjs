#!/usr/bin/env node
/*
 * `npm run dev` — 설정(~/.config/voto/config.json)의 web.port(기본 5001)로 개발 서버를 띄운다.
 * `npm run dev -- -p 3107` 처럼 포트를 넘기면 그쪽이 이긴다.
 */
import { runNext } from "./run-next.mjs";

runNext("dev");
