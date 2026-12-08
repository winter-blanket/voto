import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { EMPTY_LAYOUT, normalizeLayout, type TerminalLayout } from "./terminal-layout.ts";

/*
 * 터미널 진행 현황판의 window·pane 판과 칸에 놓은 창(sessionId)을 저장한다. 서버 전용.
 * 칸의 할 일은 여기가 아니라 데일리 노트의 태그에 있다 — terminal-layout.ts 참고.
 *
 * 브라우저 저장소가 아니라 서버 파일에 두는 이유 — 보조 모니터와 폰이 같은 배치를 봐야 한다.
 * 칸에 적히는 것은 금방 바뀌는 sessionId 라 git 에는 넣지 않는다(.gitignore).
 */
export const LAYOUT_FILE = resolve(process.cwd(), ".terminal-layout.json");

export async function readTerminalLayout(file: string = LAYOUT_FILE): Promise<TerminalLayout> {
  try {
    return normalizeLayout(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return EMPTY_LAYOUT;
  }
}

/** 반쯤 쓰인 파일을 읽는 일이 없게 임시 파일에 쓰고 바꿔 끼운다. */
export async function writeTerminalLayout(layout: TerminalLayout, file: string = LAYOUT_FILE): Promise<TerminalLayout> {
  const clean = normalizeLayout(layout);
  await writeFile(`${file}.tmp`, JSON.stringify(clean, null, 2));
  await rename(`${file}.tmp`, file);
  return clean;
}
