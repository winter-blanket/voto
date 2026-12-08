// voto-guard: Voto 웹 개발 서버를 사용자가 끄라고 할 때까지 살려 둔다.
//
// 한 번 켜면 끄라고 하기 전까지 늘 떠 있어야 하는 서버는 Voto 웹(<voto>/web, 기본 5001) 하나다.
// 다른 세션의 서브에이전트가 제 테스트 서버를 치우려고 `pkill -f next-server` 처럼 이름으로 쓸어 담아
// 끄면 Voto 까지 같이 죽는다(2026-10-29 하루에 세 번). 그래서 Bash 호출을 두 관문으로 거른다.
//
// tool.call (Bash):
//   ① 끄기 관문 — 명령이 Voto 프로세스(5001 을 듣는 프로세스와 그 부모·자식)를 건드리면 막는다.
//      pkill·killall 은 같은 인수로 pgrep 을 돌려 실제로 걸리는 pid 를 보고, kill 은 적힌 pid 를 본다.
//      `lsof -ti:5001 | xargs kill` 처럼 pid 가 실행 중에 정해지는 명령은 5001 이 적혀 있으면 막는다.
//   ② 포트 관문 — <voto>/web 이 아닌 폴더에서 5001 포트로 서버를 띄우면 막는다.
//
// 포트와 폴더는 따로 정하지 않으면 스스로 찾는다 — 포트는 ~/.config/voto/config.json 의 web.port,
// 폴더는 이 플러그인이 놓인 voto 저장소의 web/ 이다. /plugin 설정에 값을 넣으면 그쪽이 이긴다.
// prompt.submit: 사용자가 Voto 서버를 끄라고 하면 몇 턴 동안 ① 을 연다.
// turn.complete: 그 허용을 턴 단위로 소모한다.
//
// 호스트가 on(...) 과 $.noun.method(...) 를 소스에서 읽으므로 글자 그대로 적고,
// $ 를 받는 헬퍼는 모두 최상위 함수로 둔다.

const DEFAULTS = {
  port: "5001",
  votoDir: "",
  turnBudget: "2",
};

// 사용자가 Voto 서버를 끄라는 말. 대상과 동사가 한 줄 안에 함께 있어야 한다.
const STOP_RE =
  /(voto|보토|5001|개발\s*서버|dev\s*서버|웹\s*서버|웹페이지|웹|서버)[^\n]{0,20}?(꺼|끄|끈|내려|내리|종료|중지|멈춰|죽여|재시작|다시\s*띄|stop|kill|restart)/i;

let opts = DEFAULTS;

const state = {
  // { reason, turnsLeft } 이거나 null. null 이면 Voto 를 끄지 못한다.
  stopOk: null,
};

export function register(on, options) {
  opts = { ...DEFAULTS, ...pickSet(options) };

  on("session.start", async ($, e, next) => {
    const result = await next(e);
    state.stopOk = null;
    await discover($, options);
    try {
      await $.command.register({ name: "voto-stop-ok", description: "voto-guard: Voto 개발 서버 끄기를 허용한다", argumentHint: "[턴 수]" });
    } catch {
      // 명령 등록이 실패해도 관문은 돈다.
    }
    return result;
  });

  on("prompt.submit", async ($, e, next) => {
    const isPerson = (e.origin?.kind ?? "composer") === "composer";
    if (isPerson && STOP_RE.test(String(e.text ?? ""))) {
      state.stopOk = { reason: "사용자가 서버를 끄라고 함", turnsLeft: budget() };
    }
    return next(e);
  });

  on("turn.complete", async ($, e, next) => {
    const result = await next(e);
    if (e.agentId) {
      return result;
    }
    if (state.stopOk !== null) {
      state.stopOk.turnsLeft -= 1;
      if (state.stopOk.turnsLeft <= 0) {
        state.stopOk = null;
      }
    }
    return result;
  });

  on("command.run", { command: "voto-stop-ok" }, async ($, e) => {
    const asked = Number(String(argOf(e)).trim());
    const turns = Number.isFinite(asked) && asked > 0 ? Math.floor(asked) : budget();
    state.stopOk = { reason: "/voto-stop-ok", turnsLeft: turns };
    return { text: `voto-guard: Voto 개발 서버 끄기를 허용했습니다 (${turns}턴).` };
  });

  on("tool.call", { tool: "Bash" }, async ($, e, next) => {
    const command = String(e.command ?? "");
    let plan;
    try {
      plan = scan(command, port());
    } catch {
      return next(e); // 파싱이 깨지면 통과시킨다. 이 mod 가 작업을 멈추게 하면 안 된다.
    }

    // ② 포트 관문 — Voto 가 떠 있든 아니든 지킨다. 자리를 먼저 차지하면 Voto 가 못 뜬다.
    if (plan.starts.length > 0) {
      let sessionCwd = "";
      try {
        sessionCwd = await $.session.cwd();
      } catch {
        return next(e);
      }
      for (const start of plan.starts) {
        const dir = await resolveDir($, sessionCwd, start.dir);
        if (dir === null || (opts.votoDir !== "" && samePath(dir, opts.votoDir))) {
          continue;
        }
        if (start.script !== null && !(await scriptUsesPort($, dir, start.script))) {
          continue;
        }
        await toast($, `voto-guard: ${port()} 포트는 Voto 전용입니다`);
        return {
          deny:
            `voto-guard 가 이 명령을 실행하지 않았습니다. ${port()} 포트는 Voto 웹 개발 서버 전용입니다.\n` +
            `실행 폴더: ${dir}\n` +
            `지금 할 일: 같은 명령을 ${port()} 이 아닌 다른 포트로 다시 실행하세요` +
            (start.script !== null ? ` (package.json 의 ${start.script} 스크립트에 ${port()} 이 박혀 있으면 실행할 때 포트를 따로 넘기세요).` : "."),
        };
      }
    }

    // ① 끄기 관문
    if (plan.kills.length === 0 || state.stopOk !== null) {
      return next(e);
    }
    let tree;
    try {
      tree = await votoTree($);
    } catch {
      return next(e);
    }
    if (tree.pids.size === 0) {
      return next(e); // Voto 가 떠 있지 않으면 지킬 게 없다
    }
    for (const kill of plan.kills) {
      let hit = false;
      if (kill.mentionsPort) {
        hit = true;
      } else if (kill.pids !== null) {
        hit = kill.pids.some((pid) => (pid === -1 ? true : pid < 0 ? tree.pgids.has(-pid) : tree.pids.has(pid)));
      } else if (kill.pgrep !== null) {
        try {
          hit = (await pgrep($, kill.pgrep)).some((pid) => tree.pids.has(pid));
        } catch {
          hit = false;
        }
      }
      if (hit) {
        await toast($, `voto-guard: Voto 개발 서버(${port()})를 끄는 명령을 막았습니다`);
        return {
          deny:
            `voto-guard 가 이 명령을 실행하지 않았습니다. 이 명령은 Voto 웹 개발 서버(${port()} 포트)까지 끕니다 — ` +
            `Voto 는 사용자가 끄라고 할 때까지 늘 떠 있어야 합니다.\n` +
            `걸린 부분: ${kill.text}\n` +
            `지금 할 일: 내가 띄운 서버만 포트로 골라 끄세요. 예: lsof -ti:<내 포트> -sTCP:LISTEN | xargs kill\n` +
            `pkill -f "next dev" / pkill -f next-server / killall node 처럼 이름으로 쓸어 담는 명령은 쓰지 마세요. ` +
            `Voto 서버를 정말 꺼야 하면 재시도하지 말고 사용자에게 물으세요(사용자가 끄라고 하면 자동으로 풀립니다).`,
        };
      }
    }
    return next(e);
  });
}

// ---- 설정·표면 --------------------------------------------------------------

/** 값이 빈 문자열인 설정은 '정하지 않음' 으로 본다. */
function pickSet(options) {
  return Object.fromEntries(Object.entries(options ?? {}).filter(([, v]) => String(v ?? "").trim() !== ""));
}

/** 정하지 않은 포트·폴더를 voto 설정 파일과 플러그인 위치에서 찾는다. 실패하면 기본값으로 둔다. */
async function discover($, options) {
  const given = pickSet(options);
  try {
    if (!given.votoDir) {
      // 플러그인은 보통 심볼릭 링크로 걸리므로 실제 위치로 풀어서 <voto>/web 을 잡는다.
      const here = decodeURIComponent(new URL(".", import.meta.url).pathname);
      const run = await $.process.run(["sh", "-c", 'cd -P "$1" && cd -P ../.. && pwd -P', "sh", here], { timeoutMs: 5000 });
      if (run.exitCode === 0 && run.stdout.trim() !== "") {
        opts.votoDir = `${run.stdout.trim()}/web`;
      }
    }
    if (!given.port) {
      const run = await $.process.run(["sh", "-c", 'cat "${VOTO_CONFIG:-$HOME/.config/voto/config.json}"'], { timeoutMs: 5000 });
      const config = run.exitCode === 0 ? JSON.parse(run.stdout) : null;
      if (config?.web?.port) {
        opts.port = String(config.web.port);
      }
    }
  } catch {
    // 설정 파일이 없거나 읽지 못하면 기본값(5001)으로 돈다.
  }
}

function port() {
  return String(opts.port ?? DEFAULTS.port).trim();
}

function budget() {
  const n = Number(String(opts.turnBudget ?? DEFAULTS.turnBudget).trim());
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 2;
}

function argOf(e) {
  return e?.args ?? e?.argument ?? e?.arguments ?? e?.text ?? "";
}

async function toast($, text) {
  try {
    await $.ui.toast(text, 8000);
  } catch {
    // 토스트는 거들 뿐이다
  }
}

function samePath(a, b) {
  return String(a).replace(/\/+$/, "") === String(b).replace(/\/+$/, "");
}

// ---- 프로세스 읽기 ----------------------------------------------------------

/** Voto 프로세스 묶음: 포트를 듣는 프로세스, 그 위로 node·npm·next 부모, 그 아래 자식 전부. */
async function votoTree($) {
  const lsof = await $.process.run(["lsof", "-nP", `-iTCP:${port()}`, "-sTCP:LISTEN", "-t"], { timeoutMs: 5000 });
  const listeners = parsePids(lsof.stdout);
  if (listeners.length === 0) {
    return { pids: new Set(), pgids: new Set() };
  }
  const ps = await $.process.run(["ps", "-axo", "pid=,ppid=,pgid=,command="], { timeoutMs: 5000 });
  return treeOf(parsePs(ps.stdout), listeners);
}

/** 같은 인수로 pgrep 을 돌려 걸리는 pid. */
async function pgrep($, args) {
  const run = await $.process.run(["pgrep", ...args], { timeoutMs: 5000 });
  return parsePids(run.stdout);
}

/** cd 대상을 절대 경로로 바꾼다. 경로는 인수로만 넘기므로 안에 든 건 실행되지 않는다. */
const CD_SCRIPT = `unset CDPATH; d="$1"; case "$d" in "~") d="$HOME";; "~/"*) d="$HOME/\${d#\\~/}";; esac; cd -- "$d" 2>/dev/null && pwd -P`;

async function resolveDir($, sessionCwd, dir) {
  if (dir === null || dir === undefined || dir === "-") {
    return sessionCwd;
  }
  const run = await $.process.run(["bash", "-c", CD_SCRIPT, "voto-guard", dir], { cwd: sessionCwd, timeoutMs: 5000 });
  const out = run.stdout.trim();
  return run.exitCode === 0 && out !== "" ? out : null;
}

/** 그 폴더 package.json 의 스크립트가 이 포트를 박아 두었는가. */
async function scriptUsesPort($, dir, script) {
  const run = await $.process.run(["cat", "package.json"], { cwd: dir, timeoutMs: 5000 });
  if (run.exitCode !== 0) {
    return false;
  }
  try {
    const pkg = JSON.parse(run.stdout);
    const body = pkg?.scripts?.[script];
    if (typeof body !== "string") {
      return false;
    }
    // Voto 웹 사본(워크트리 등)은 포트를 스크립트에 적지 않고 voto 설정에서 읽어 똑같이 5001 을 잡는다.
    if (pkg?.name === "voto-web" && /scripts\/(dev|start)\.mjs/.test(body)) {
      return true;
    }
    return portTokenIn(tokenize(body), port());
  } catch {
    return false;
  }
}

function parsePids(text) {
  return String(text ?? "")
    .split("\n")
    .map((line) => Number(line.trim().split(/\s+/)[0]))
    .filter((n) => Number.isInteger(n) && n > 0);
}

/** `ps -axo pid=,ppid=,pgid=,command=` 를 [{ pid, ppid, pgid, command }] 로. */
function parsePs(text) {
  const rows = [];
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    if (m !== null) {
      rows.push({ pid: Number(m[1]), ppid: Number(m[2]), pgid: Number(m[3]), command: m[4] });
    }
  }
  return rows;
}

const SERVER_PROCESS_RE = /(^|\/)(node|npm|npx|next|next-server)(\s|$)|next-server|next dev|npm run dev/;

/** 포트를 듣는 pid 에서 위로는 서버 프로세스인 부모까지, 아래로는 자식 전부. */
function treeOf(rows, listeners) {
  const byPid = new Map(rows.map((row) => [row.pid, row]));
  const roots = new Set();
  for (const pid of listeners) {
    let top = pid;
    let parent = byPid.get(byPid.get(top)?.ppid);
    while (parent !== undefined && parent.pid > 1 && SERVER_PROCESS_RE.test(parent.command)) {
      top = parent.pid;
      parent = byPid.get(parent.ppid);
    }
    roots.add(top);
  }
  const pids = new Set();
  const stack = [...roots, ...listeners];
  while (stack.length > 0) {
    const pid = stack.pop();
    if (pids.has(pid)) {
      continue;
    }
    pids.add(pid);
    for (const row of rows) {
      if (row.ppid === pid) {
        stack.push(row.pid);
      }
    }
  }
  const pgids = new Set([...pids].map((pid) => byPid.get(pid)?.pgid).filter((g) => g !== undefined && g > 1));
  return { pids, pgids };
}

// ---- 명령줄 읽기 ------------------------------------------------------------
// commit-guard 의 세그먼트 분해와 같은 틀이다. 셸을 다 읽진 않고, 끄기·띄우기를 알아볼 만큼만 본다.

const PREFIXES = new Set(["command", "exec", "env", "nohup", "time", "then", "do", "else", "!", "sudo"]);
const KILL_VERB_RE = /(^|[\s;&|(`$])(kill|pkill|killall)(\s|$)|kill-port|fuser\s+(-\S*\s+)*-k/;
const SERVER_CMDS = new Set([
  "next", "vite", "npm", "pnpm", "yarn", "bun", "npx", "node", "python", "python3", "serve", "http-server",
  "uvicorn", "flask", "gunicorn", "rails", "php", "astro", "nuxt", "remix", "webpack", "webpack-dev-server", "deno",
]);
// pkill 이 받는 옵션 중 값이 붙는 것. pgrep 으로 그대로 넘긴다.
const PGREP_VALUE_OPTIONS = new Set(["-u", "-U", "-g", "-G", "-t", "-P", "-s", "-F", "-L"]);
const SIGNAL_RE = /^-(\d+|[A-Z][A-Z0-9]*|SIG[A-Z0-9]+)$/;

/** 명령줄에서 { kills, starts } 를 뽑는다. */
function scan(command, thePort) {
  const kills = [];
  const starts = [];
  // pid 가 실행 중에 정해지는 끄기(`lsof … | xargs kill`, `kill $(…)`)는 명령 전체에 포트가 적혔는지로 본다.
  const portInCommand = new RegExp(`(^|[^0-9])${thePort}([^0-9]|$)`).test(command);
  if (KILL_VERB_RE.test(command) && portInCommand) {
    kills.push({ text: command.trim().slice(0, 160), mentionsPort: true, pids: null, pgrep: null });
  }

  let dir = null;
  const scopes = [];
  const pushed = [];
  for (const raw of command.split(/&&|\|\||;|\||\n/)) {
    const opens = raw.match(/^\s*\(+/)?.[0].trim().length ?? 0;
    const tail = raw.replace(/(?:\s*(?:\d*>>?|&>>?|<)\s*\S+|\s*&)+\s*$/, "");
    const closes = tail.match(/\)+\s*$/)?.[0].trim().length ?? 0;
    for (let k = 0; k < opens; k += 1) {
      scopes.push(dir);
    }
    const found = classifySegment(raw, dir, pushed, thePort);
    if (found?.cd !== undefined) {
      dir = found.cd;
    } else if (found?.kill !== undefined) {
      kills.push(found.kill);
    } else if (found?.start !== undefined) {
      starts.push(found.start);
    }
    for (let k = 0; k < closes && scopes.length > 0; k += 1) {
      dir = scopes.pop();
    }
  }
  return { kills, starts };
}

function joinDir(dir, arg) {
  if (arg === undefined || arg === "~" || arg.startsWith("/") || arg.startsWith("~/")) {
    return arg ?? "~";
  }
  return dir ? `${dir}/${arg}` : arg;
}

/** 한 세그먼트: { cd } | { kill } | { start } | null. */
function classifySegment(segment, dir, pushed, thePort) {
  const text = segment.trim().replace(/^[({]+\s*/, "").replace(/\s*[)}]+$/, "");
  const words = tokenize(text);
  const envs = [];
  while (words.length > 0 && (PREFIXES.has(words[0]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0]))) {
    const w = words.shift();
    if (w.includes("=")) {
      envs.push(w);
    }
  }
  const [first, ...args] = words;
  if (first === undefined) {
    return null;
  }
  const cmd = first.replace(/^\\/, "").split("/").pop();
  if (cmd === "cd") {
    return { cd: args[0] === "-" ? "-" : joinDir(dir, args[0]) };
  }
  if (cmd === "pushd") {
    pushed.push(dir);
    return { cd: joinDir(dir, args[0]) };
  }
  if (cmd === "popd") {
    return { cd: pushed.length > 0 ? pushed.pop() : "-" };
  }
  if (cmd === "xargs") {
    return null; // `… | xargs kill` 은 scan 이 명령 전체로 본다
  }

  if (cmd === "kill") {
    const pids = [];
    let afterDashes = false; // `--` 뒤의 `-1234` 는 시그널이 아니라 프로세스 그룹이다
    for (const a of args) {
      if (a === "--") {
        afterDashes = true;
        continue;
      }
      if (!afterDashes && (SIGNAL_RE.test(a) || a === "-s" || a === "-n" || /^[A-Z]+$/.test(a))) {
        continue;
      }
      if (/^-?\d+$/.test(a)) {
        pids.push(Number(a));
      } else if (!a.startsWith("-")) {
        return null; // `$PID`·`%1` 처럼 실행 중에 정해지는 값 — scan 의 포트 검사에 맡긴다
      }
    }
    return pids.length > 0 ? { kill: { text, mentionsPort: false, pids, pgrep: null } } : null;
  }
  if (cmd === "pkill") {
    const rest = [];
    for (let i = 0; i < args.length; i += 1) {
      const a = args[i];
      if (SIGNAL_RE.test(a)) {
        continue;
      }
      rest.push(a);
      if (PGREP_VALUE_OPTIONS.has(a) && i + 1 < args.length) {
        rest.push(args[i + 1]);
        i += 1;
      }
    }
    return rest.some((a) => !a.startsWith("-")) ? { kill: { text, mentionsPort: false, pids: null, pgrep: rest } } : null;
  }
  if (cmd === "killall") {
    const regex = args.includes("-m");
    const names = [];
    for (let i = 0; i < args.length; i += 1) {
      const a = args[i];
      if (a === "-s" || a === "-u" || a === "-t" || a === "-c") {
        i += 1;
        continue;
      }
      if (!a.startsWith("-")) {
        names.push(a);
      }
    }
    if (names.length === 0) {
      return null;
    }
    // killall 은 이름을 정확히 맞추고, -m 이면 정규식이다. 이름을 | 로 엮어 pgrep 한 번에 묻는다.
    const pattern = regex ? names.join("|") : `^(${names.map(escapeRe).join("|")})$`;
    return { kill: { text, mentionsPort: false, pids: null, pgrep: [pattern] } };
  }

  if (SERVER_CMDS.has(cmd) && (portTokenIn(args, thePort) || envs.some((v) => v === `PORT=${thePort}`))) {
    return { start: { dir, script: null } };
  }
  // `npm run dev` 처럼 포트가 package.json 스크립트 안에 숨은 경우. 실행 폴더에서 읽어 본다.
  // `npm run dev -- -p 3107` 처럼 실행할 때 포트를 따로 넘기면 스크립트의 포트를 덮으니 볼 필요 없다.
  const script = runScriptOf(cmd, args);
  const overridesPort = args.some((a, i) => /^-(p|-port)$/.test(a) && /^\d+$/.test(args[i + 1] ?? "") || /^--port=\d+$/.test(a));
  if (script !== null && !overridesPort && !envs.some((v) => /^PORT=\d+$/.test(v))) {
    return { start: { dir, script } };
  }
  return null;
}

/** 낱말 안에 이 포트를 지정하는 꼴이 있는가: `-p 5001`, `--port=5001`, `:5001`, `http.server 5001`. */
function portTokenIn(words, thePort) {
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (w === `PORT=${thePort}` || w.endsWith(`=${thePort}`) && /^-/.test(w)) {
      return true;
    }
    if (/^-(p|l|-port|-listen)$/.test(w) && words[i + 1] === thePort) {
      return true;
    }
    if (new RegExp(`^-p${thePort}$`).test(w) || new RegExp(`:${thePort}$`).test(w)) {
      return true;
    }
    if (w === "http.server" && words[i + 1] === thePort) {
      return true;
    }
  }
  return false;
}

/** `npm run dev` · `pnpm dev` · `yarn dev` 의 스크립트 이름. 아니면 null. */
function runScriptOf(cmd, args) {
  if (!["npm", "pnpm", "yarn", "bun"].includes(cmd)) {
    return null;
  }
  const words = args.filter((a) => !a.startsWith("-"));
  if (words[0] === "run" || words[0] === "run-script") {
    return words[1] ?? null;
  }
  if (cmd === "npm") {
    return words[0] === "start" ? "start" : null;
  }
  const builtin = new Set(["install", "add", "remove", "i", "ci", "test", "exec", "dlx", "x", "create", "init", "update", "upgrade", "why", "list", "ls", "link", "publish", "pack"]);
  return words[0] !== undefined && !builtin.has(words[0]) ? words[0] : null;
}

function escapeRe(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 한 세그먼트를 낱말로. 따옴표만 지킨다 — 플래그와 경로를 읽을 정도면 된다. */
function tokenize(text) {
  const words = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    words.push(m[1] ?? m[2] ?? m[3]);
  }
  return words;
}

// 테스트에서 쓰는 통로. 호스트는 register 만 본다.
export const internals = { scan, treeOf, parsePs, parsePids, portTokenIn, runScriptOf, STOP_RE };
