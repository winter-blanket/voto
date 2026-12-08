import { open, readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  parseTranscriptTitles,
  projectSlug,
  sortSessions,
  toSession,
  type SessionFile,
  type TerminalSession,
  type TranscriptTitles,
} from "./terminal-sessions.ts";
import { claudeConfigDirs } from "./voto-config.ts";

/*
 * Claude Code 설정 폴더를 읽어 열린 대화창 목록을 만든다. 서버 전용.
 *
 * 설정 폴더는 Voto 설정 파일의 `claudeConfigDirs`(기본 ~/.claude)를 모두 본다. 터미널의 `claude` 를
 * 별칭으로 CLAUDE_CONFIG_DIR 을 붙여 띄우더라도 웹 서버는 그 환경변수 없이 돌기 때문에,
 * 환경변수에만 기대면 아무것도 못 찾는다. 환경변수가 있으면 그 폴더도 함께 본다(lib/voto-config.ts).
 */
/** 대화 기록 끝에서 제목을 찾을 만큼만 읽는다. 기록이 10MB 를 넘기도 해 통째로 읽지 않는다. */
const TAIL_BYTES = 256 * 1024;

/** 제목 캐시 — 기록 파일이 그대로면(크기·수정 시각) 다시 읽지 않는다. 화면이 2초마다 묻는다. */
const titleCache = new Map<string, { key: string; titles: TranscriptTitles }>();

/** 프로세스가 살아 있는지. 창을 닫았는데 파일이 남는 경우(강제 종료 등)를 걸러낸다. */
function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM 은 살아 있지만 신호를 보낼 권한이 없다는 뜻이다.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

async function readTail(path: string, size: number): Promise<string> {
  const handle = await open(path, "r");
  try {
    const length = Math.min(size, TAIL_BYTES);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, size - length);
    return buffer.toString("utf8");
  } finally {
    await handle.close();
  }
}

async function readTitles(configDir: string, file: SessionFile): Promise<TranscriptTitles> {
  const path = join(configDir, "projects", projectSlug(file.cwd), `${file.sessionId}.jsonl`);
  try {
    const info = await stat(path);
    const key = `${info.size}:${info.mtimeMs}`;
    const cached = titleCache.get(path);
    if (cached?.key === key) return cached.titles;

    const titles = parseTranscriptTitles(await readTail(path, info.size));
    titleCache.set(path, { key, titles });
    return titles;
  } catch {
    // 첫 프롬프트 전이라 기록 파일이 아직 없을 수 있다.
    return {};
  }
}

async function readSessionFile(path: string): Promise<SessionFile | null> {
  try {
    const file = JSON.parse(await readFile(path, "utf8")) as SessionFile;
    return typeof file.pid === "number" && typeof file.sessionId === "string" ? file : null;
  } catch {
    // Claude Code 가 쓰는 중이라 반쯤 쓰인 파일일 수 있다 — 다음 차례에 다시 읽힌다.
    return null;
  }
}

export async function readTerminalSessions(): Promise<TerminalSession[]> {
  const sessions = new Map<string, TerminalSession>();

  for (const configDir of claudeConfigDirs()) {
    const dir = join(configDir, "sessions");
    let names: string[];
    try {
      names = (await readdir(dir)).filter((name) => /^\d+\.json$/.test(name));
    } catch {
      continue;
    }

    const files = await Promise.all(names.map((name) => readSessionFile(join(dir, name))));
    for (const file of files) {
      // 백그라운드 에이전트 같은 다른 종류는 터미널 창이 아니다.
      if (!file || (file.kind && file.kind !== "interactive") || !isAlive(file.pid)) continue;
      sessions.set(file.sessionId, toSession(file, await readTitles(configDir, file)));
    }
  }

  return sortSessions([...sessions.values()]);
}
