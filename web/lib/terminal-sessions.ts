/*
 * 터미널에 열어 둔 Claude Code 창들의 진행 상태 — 순수 로직과 타입.
 *
 * 상태의 출처는 Claude Code 자신이다. Claude Code 는 실행 중인 대화창마다
 * `<설정 폴더>/sessions/<pid>.json` 을 쓰고, 그 안의 `status` 를 턴이 돌 때마다 고친다
 * (`busy` 작업 중 · `shell` 턴은 끝났지만 백그라운드 셸이 도는 중 · `waiting` 사용자 응답 대기 ·
 * `idle` 모든 작업 끝). 훅을 따로 걸 필요가 없다.
 * 다만 문서화된 형식이 아니라 Claude Code 내부 파일이라, 버전이 바뀌어 모르는 값이 오면
 * 완료로 읽고 넘어간다 — 화면이 깨지지 않는 쪽을 고른다.
 *
 * 창 이름은 대화 기록(jsonl)에 Claude Code 가 붙여 둔 제목을 쓴다. `/rename` 으로 직접 붙인
 * 이름이 있으면 그것이 먼저, 없으면 자동 제목(ai-title), 그것도 없으면 Claude Code 가 지은
 * 기본 이름(`work-ca` 같은)이다.
 *
 * fs 를 쓰는 쪽(terminal-sessions-store.ts)과 떼어 둔 이유는 photos.ts 와 같다 —
 * 화면(클라이언트 컴포넌트)이 타입과 상태 이름을 가져다 쓴다.
 */

export type SessionState = "running" | "waiting" | "done";

export type TerminalSession = {
  sessionId: string;
  /** 창 이름 — 직접 붙인 이름 → 자동 제목 → 기본 이름 순. */
  title: string;
  /** 작업 폴더 이름(경로 마지막 칸). */
  folder: string;
  state: SessionState;
  /** waiting 일 때 무엇을 기다리는지 — Claude Code 가 적는 값 그대로("permission prompt" 등). */
  waitingFor?: string;
  /** 지금 상태가 된 시각(ms). */
  since: number;
  /** 창을 연 시각(ms). 화면 순서의 기준이다. */
  startedAt: number;
};

/** sessions/<pid>.json 에서 쓰는 필드만. */
export type SessionFile = {
  pid: number;
  sessionId: string;
  cwd: string;
  startedAt: number;
  kind?: string;
  name?: string;
  nameSource?: string;
  status?: string;
  waitingFor?: string;
  statusUpdatedAt?: number;
  updatedAt?: number;
};

export type TranscriptTitles = { customTitle?: string; aiTitle?: string };

/**
 * Claude Code 의 status 값을 화면의 세 상태로 옮긴다. 모르는 값은 완료로 둔다.
 * `shell` 은 답변은 끝났지만 백그라운드 작업이 아직 도는 중이라 완료가 아니다.
 */
export function toState(status: string | undefined): SessionState {
  if (status === "busy" || status === "shell") return "running";
  if (status === "waiting") return "waiting";
  return "done";
}

/**
 * 대화 기록 끝부분에서 제목을 찾는다. 제목 줄은 대화가 이어질 때마다 다시 적히므로
 * 가장 나중 것이 지금 이름이다. 잘린 첫 줄이나 깨진 줄은 건너뛴다.
 */
export function parseTranscriptTitles(text: string): TranscriptTitles {
  const titles: TranscriptTitles = {};
  for (const line of text.split("\n")) {
    if (!line.includes('"custom-title"') && !line.includes('"ai-title"')) continue;
    try {
      const entry = JSON.parse(line) as { type?: string; customTitle?: string; aiTitle?: string };
      if (entry.type === "custom-title" && entry.customTitle) titles.customTitle = entry.customTitle;
      if (entry.type === "ai-title" && entry.aiTitle) titles.aiTitle = entry.aiTitle;
    } catch {
      // 읽기 시작점이 줄 가운데라 첫 줄이 잘려 있을 수 있다.
    }
  }
  return titles;
}

export function pickTitle(file: Pick<SessionFile, "name" | "nameSource">, titles: TranscriptTitles): string {
  // nameSource 가 derived 가 아니면 사람이 붙인 이름이다.
  if (file.name && file.nameSource && file.nameSource !== "derived") return file.name;
  return titles.customTitle ?? titles.aiTitle ?? file.name ?? "이름 없는 창";
}

/** Claude Code 가 대화 기록을 두는 폴더 이름 — 작업 경로의 영숫자 아닌 글자를 `-` 로 바꾼다. */
export function projectSlug(cwd: string): string {
  return cwd.replace(/[^a-zA-Z0-9]/g, "-");
}

export function toSession(file: SessionFile, titles: TranscriptTitles): TerminalSession {
  const state = toState(file.status);
  return {
    sessionId: file.sessionId,
    title: pickTitle(file, titles),
    folder: file.cwd.split("/").filter(Boolean).pop() ?? file.cwd,
    state,
    ...(state === "waiting" && file.waitingFor && { waitingFor: file.waitingFor }),
    since: file.statusUpdatedAt ?? file.updatedAt ?? file.startedAt,
    startedAt: file.startedAt,
  };
}

/** 연 순서대로 — 자리가 흔들리지 않아야 화면의 n 번째 칸을 터미널의 어느 창과 짝지어 기억할 수 있다. */
export function sortSessions(sessions: TerminalSession[]): TerminalSession[] {
  return [...sessions].sort((a, b) => a.startedAt - b.startedAt);
}

/** "방금" · "3분" · "1시간 20분" — 상태가 이어진 시간. */
export function formatElapsed(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`;
}
