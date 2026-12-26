"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Columns3, EyeOff, Plus, Rows3, Settings } from "lucide-react";
import { CopyTitleButton } from "@/components/CopyTitleButton";
import { IconButton } from "@/components/IconButton";
import { cn } from "@/lib/cn";
import { BOARD_ACTION_EVENT, CARD_DRAG_TYPE, readCardSource, writeCardSource } from "@/lib/card-drag";
import {
  MAX_PANES,
  type Board,
  type BoardAction,
  type BoardCell,
  type CardSource,
  type CardTarget,
} from "@/lib/terminal-layout";
import { formatElapsed, type SessionState, type TerminalSession } from "@/lib/terminal-sessions";

/*
 * 화면 맨 위 터미널 진행 현황판 — 터미널(Warp)과 같은 모양의 window·pane 판.
 *
 * 창을 여러 Desktop 에 흩어 두면 알림만으로는 어느 창이 끝났는지 모른다. 보조 모니터·폰에 늘
 * 띄워 두는 이 화면에서 한눈에 보이게 하려는 것이다. /api/terminal-board 를 2초마다 묻는다.
 *
 * 칸에는 그 칸에 올린 할 일(데일리 노트의 `(#W paneP)` 태그)과 그 칸에 놓은 Claude Code 창이
 * 놓인다. 할 일 하나가 카드 하나라 한 칸에 할 일이 여럿이면 카드가 세로로 쌓이고, 카드 색은 모두
 * 그 칸 창의 진행 상태다. 할 일 없이 창만 놓인 칸은 창 이름 카드 하나다 — 규칙은
 * lib/terminal-layout.ts. 태그가 가리키는 window·pane 은 판에 저절로 생긴다.
 *
 * 카드를 옮기는 길:
 *   - 칸의 할 일 카드를 다른 칸에 놓으면 그 할 일만 옮겨 간다. 창만 놓인 카드끼리는 내용을 맞바꾼다.
 *   - 오늘 할 일 목록의 할 일을 칸에 놓으면 그 칸에 올라간다(태그가 붙는다).
 *   - 새로 연 창은 '숨긴 창'에 들어가 있다. `숨기기` 를 눌러 펼친 뒤 칸으로 끌어내 짝을 맞춘다.
 *   - 칸의 할 일 카드를 `숨기기` 나 오늘 할 일 목록에 놓으면 그 할 일만 목록으로 돌아가고 창은 칸에
 *     남는다. 창을 숨기려면 할 일을 다 내린 뒤 창만 남은 카드를 `숨기기` 에 놓는다
 *     (TodayDropZone 이 BOARD_ACTION_EVENT 로 조작을 넘긴다).
 *
 * 상태는 카드 색으로 읽는다. 돌고 있는 창은 primary, 내 대답을 기다리는 창은 노랑(secondary),
 * 끝난 창은 흰 카드, 창을 아직 놓지 않은 할 일은 흰 카드다. 창이 붙었는지는 테두리로 읽는다 —
 * 붙어 있으면 검은 실선, 없으면 검은 점선(CardFrame). 카드에는 제목과, 끝난 창이면 끝난 지
 * 얼마나 됐는지만 둔다.
 */
const POLL_MS = 2000;

const STATE_STYLE: Record<SessionState, { card: string; time: string; label: string; swatch: string }> = {
  running: { card: "bg-primary text-on-primary", time: "text-on-primary", label: "진행 중", swatch: "bg-primary" },
  waiting: { card: "bg-warning text-background", time: "text-background", label: "응답 필요", swatch: "bg-warning" },
  done: {
    card: "bg-surface text-foreground",
    time: "text-muted",
    label: "완료",
    swatch: "border border-foreground bg-surface",
  },
};

/** 창을 아직 놓지 않은 할 일 카드. */
const NO_SESSION = {
  card: "bg-surface text-foreground",
  label: "창 연결 전",
  swatch: "border border-dotted border-foreground bg-surface",
};

/**
 * 카드 테두리 — 창이 붙어 있으면 실선, 없으면 점선. 둘 다 검정 2px.
 *
 * CSS `border-style: dotted` 는 점 사이 간격을 못 넓혀서 SVG 선으로 그린다. 점은 길이 0 짜리
 * 대시에 둥근 끝을 달아 만든다(`0 8` — 지름 2 점마다 6 만큼 띄운다). 실선도 같은 SVG 로 그려야
 * 두 카드의 안쪽 여백이 똑같다. 선의 중심이 카드 가장자리에서 1px(`inset-px`) 안쪽이라 둥근
 * 모서리 반지름도 rounded-lg(16) 에서 1 을 뺀다.
 */
function CardFrame({ connected }: { connected: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-px">
      <svg className="size-full overflow-visible">
        <rect
          width="100%"
          height="100%"
          rx="15"
          fill="none"
          className="stroke-foreground"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={connected ? undefined : "0 8"}
        />
      </svg>
    </div>
  );
}

function CardFace({
  title,
  copyTitle,
  session,
  showElapsed = true,
  stacked = false,
  now,
  source,
  hint,
}: {
  title: string;
  /** 복사 버튼이 복사할 할 일 이름. 할 일 없이 창만 놓인 칸이면 비워 둔다. */
  copyTitle?: string;
  session: TerminalSession | null;
  showElapsed?: boolean;
  stacked?: boolean;
  now: number;
  source: CardSource;
  hint?: string;
}) {
  const style = session ? STATE_STYLE[session.state] : null;

  return (
    <div
      draggable
      onDragStart={(e) => writeCardSource(e, source)}
      title={hint}
      className={cn(
        // corner-round — SVG 테두리는 원 모서리라, 카드 면도 원으로 깎아야 스퀘어클 모서리가 선 밖으로 비치지 않는다.
        "corner-round relative flex cursor-grab flex-col gap-xs rounded-lg p-compact active:cursor-grabbing",
        // 칸에 카드가 하나면 칸 높이를 채우고, 여럿이면 제 높이로 쌓는다.
        stacked ? "" : "h-full",
        style?.card ?? NO_SESSION.card,
      )}
    >
      <CardFrame connected={session !== null} />
      <div className="flex items-start gap-xs">
        <p className="line-clamp-2 flex-1 text-label-bold lg:text-body-md-bold">{title}</p>
        {copyTitle && <CopyTitleButton title={copyTitle} className="text-label-bold lg:text-body-md-bold" />}
      </div>
      {showElapsed && session?.state === "done" && (
        <p className={cn("text-label", style!.time)}>{formatElapsed(now - session.since)} 전</p>
      )}
    </div>
  );
}

function Cell({ window, cell, now }: { window: number; cell: BoardCell; now: number }) {
  const session = cell.session;
  if (cell.todos.length === 0 && !session) {
    return (
      <div className="flex h-full min-h-20 items-center justify-center rounded-lg border border-dashed border-label-400 text-label text-label-300">
        pane {cell.pane}
      </div>
    );
  }

  const label = session ? STATE_STYLE[session.state].label : NO_SESSION.label;
  if (cell.todos.length === 0) {
    return (
      <CardFace
        title={session!.title}
        session={session}
        now={now}
        source={{ kind: "cell", window, pane: cell.pane }}
        hint={label}
      />
    );
  }

  return (
    <div className="flex h-full flex-col gap-xs">
      {cell.todos.map((todo, i) => (
        <CardFace
          key={`${todo.line}-${todo.title}`}
          title={todo.title}
          copyTitle={todo.title}
          // 끝난 지 얼마나 됐는지는 칸의 창 하나에 대한 것이라 맨 위 카드에만 단다.
          session={session}
          showElapsed={i === 0}
          stacked={cell.todos.length > 1}
          now={now}
          source={{ kind: "cell", window, pane: cell.pane, todo: { line: todo.line, title: todo.title } }}
          // 할 일 이름이 제목을 차지하면 어느 창이 붙어 있는지 안 보인다 — 마우스를 올리면 창 이름이 나온다.
          hint={session ? `${label} · 창: ${session.title}` : label}
        />
      ))}
    </div>
  );
}

/** 카드를 놓을 수 있는 자리. 끌고 있는 카드가 위에 오면 테두리로 짚어 준다. */
function DropZone({
  target,
  onDrop,
  className,
  children,
}: {
  target: CardTarget;
  onDrop: (source: CardSource, target: CardTarget) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const [over, setOver] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(CARD_DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const source = readCardSource(e);
        if (source) onDrop(source, target);
      }}
      className={cn("rounded-lg", over && "ring-2 ring-primary", className)}
    >
      {children}
    </div>
  );
}

function WindowSettings({
  panes,
  onPanes,
  onRemove,
}: {
  panes: number;
  onPanes: (panes: number) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // 바깥을 누르거나 Escape 로 닫는다 (달력 상세 서랍과 같은 규칙).
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <IconButton size="sm" aria-label="window 설정" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Settings size={18} className="text-label-300" />
      </IconButton>

      {open && (
        <div className="absolute top-full right-0 z-10 mt-xs flex w-56 flex-col gap-sm wb-surface wb-level-3 rounded-lg p-sm">
          <p className="text-label-bold text-label-200">pane 개수</p>
          <div className="grid grid-cols-4 gap-xs">
            {Array.from({ length: MAX_PANES }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onPanes(n)}
                className={cn(
                  "h-9 cursor-pointer rounded-md text-body-md-bold",
                  n === panes ? "bg-primary text-on-primary" : "bg-label-600 text-label-200",
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
            className="h-9 cursor-pointer rounded-md text-left text-label-bold text-danger"
          >
            window 삭제
          </button>
        </div>
      )}
    </div>
  );
}

/*
 * window 안 pane 배치. `null` 이면 화면 폭을 따른다 — `lg` 부터 가로 한 줄, 그 아래는 세로로 쌓기.
 * 아이패드 미니 같은 작은 보조 모니터는 폭만으로는 원하는 배치가 안 나와 `레이아웃 바꾸기` 로
 * 손으로 고정한다. 기기마다 화면이 달라 판(서버)이 아니라 그 브라우저 `localStorage` 에만 기억한다.
 */
type PaneLayout = "row" | "col";
const PANE_LAYOUT_KEY = "argo:pane-layout";
const PANE_LAYOUT_CLASS: Record<PaneLayout | "auto", string> = {
  auto: "flex-col lg:flex-row",
  row: "flex-row",
  col: "flex-col",
};

// 같은 탭에서 바꾼 것은 `storage` 이벤트가 오지 않아 이 이벤트로 알린다.
const PANE_LAYOUT_EVENT = "argo:pane-layout";

function subscribePaneLayout(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(PANE_LAYOUT_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PANE_LAYOUT_EVENT, onChange);
  };
}

function savedPaneLayout(): PaneLayout | null {
  try {
    const value = localStorage.getItem(PANE_LAYOUT_KEY);
    return value === "row" || value === "col" ? value : null;
  } catch {
    return null;
  }
}

export function TerminalStatus({ initial, serverNow }: { initial: Board; serverNow: number }) {
  const router = useRouter();
  const [board, setBoard] = useState(initial);
  // 경과 시간은 서버(맥) 시각으로 잰다 — 폰 시계가 맥과 몇 초 어긋나도 틀리지 않는다.
  const [now, setNow] = useState(serverNow);
  const [showHidden, setShowHidden] = useState(false);
  // 서버 렌더에서는 고른 배치를 모르니 화면 폭을 따르는 배치로 그리고, 하이드레이션 뒤 저장된 값으로 바꾼다.
  const paneLayout = useSyncExternalStore(subscribePaneLayout, savedPaneLayout, () => null);

  const togglePaneLayout = () => {
    const current = paneLayout ?? (window.matchMedia("(min-width: 64rem)").matches ? "row" : "col");
    const next: PaneLayout = current === "row" ? "col" : "row";
    try {
      localStorage.setItem(PANE_LAYOUT_KEY, next);
    } catch {
      // 저장소를 못 쓰면 바꾸지 못한다 — 화면 폭을 따르는 배치 그대로다.
    }
    window.dispatchEvent(new Event(PANE_LAYOUT_EVENT));
  };
  /*
   * 판을 고친 횟수와 보내는 중인 조작 수. 확인 요청이 떠난 뒤 여기서 판을 고쳤거나 조작이 아직
   * 안 끝났으면, 그 응답에 실린 옛 판으로 화면을 되돌리지 않는다.
   */
  const edits = useRef(0);
  const sending = useRef(0);

  useEffect(() => {
    let stopped = false;

    const check = async () => {
      const editsAtStart = edits.current;
      try {
        const res = await fetch("/api/terminal-board", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { board: Board; now: number };
        if (stopped || edits.current !== editsAtStart || sending.current > 0) return;
        setBoard(data.board);
        setNow(data.now);
      } catch {
        // 서버가 잠깐 죽었거나 네트워크가 끊긴 경우 — 마지막 상태를 그대로 두고 다음 차례에 다시 묻는다.
      }
    };

    const timer = setInterval(check, POLL_MS);
    // 모바일 사파리는 백그라운드 탭의 타이머를 멈추므로 화면이 다시 보이는 순간 바로 묻는다.
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const act = async (action: BoardAction) => {
    edits.current += 1;
    sending.current += 1;
    try {
      const res = await fetch("/api/terminal-board", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      if (res.ok) {
        const data = (await res.json()) as { board: Board; now: number };
        setBoard(data.board);
        setNow(data.now);
      }
      // 할 일이 판에 오르내리면 아래 오늘 할 일 목록도 바뀐다.
      router.refresh();
    } catch {
      // 실패하면 다음 확인 때 서버의 판으로 돌아간다.
    } finally {
      sending.current -= 1;
    }
  };

  const drop = (from: CardSource, to: CardTarget) => void act({ type: "move", from, to });

  // 판 바깥(오늘 할 일 목록)에 놓은 카드도 여기서 보낸다 — 위의 되돌림 방지 장치를 함께 타게 한다.
  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  });
  useEffect(() => {
    const onAction = (e: Event) => void actRef.current((e as CustomEvent<BoardAction>).detail);
    window.addEventListener(BOARD_ACTION_EVENT, onAction);
    return () => window.removeEventListener(BOARD_ACTION_EVENT, onAction);
  }, []);

  return (
    <section className="flex flex-col gap-sm">
      {/* 칸 제목처럼 넓은 화면에서만 단다. 폰에서는 최상위 타이틀을 두지 않는다. */}
      <div className="hidden items-center gap-md lg:flex">
        <h2 className="text-h2 text-foreground">터미널</h2>
        <ul className="flex items-center gap-sm">
          {[...(["running", "waiting", "done"] as const).map((s) => STATE_STYLE[s]), NO_SESSION].map((style) => (
            <li key={style.label} className="flex items-center gap-xs text-label text-muted">
              <span aria-hidden className={cn("size-3 rounded-sm", style.swatch)} />
              {style.label}
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-sm">
          <button
            type="button"
            onClick={togglePaneLayout}
            className="inline-flex h-9 cursor-pointer items-center gap-xs rounded-md bg-surface px-sm text-label-bold text-label-200"
          >
            {paneLayout === "col" ? <Rows3 size={16} /> : <Columns3 size={16} />}
            레이아웃 바꾸기
          </button>
          {/* 카드를 이 버튼 위에 놓으면 숨겨진다. 누르면 숨긴 창 목록을 펼치고 접는다. */}
          <DropZone target={{ kind: "hidden" }} onDrop={drop}>
            <button
              type="button"
              aria-expanded={showHidden}
              onClick={() => setShowHidden((v) => !v)}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center gap-xs rounded-md px-sm text-label-bold text-label-200",
                showHidden ? "bg-label-600" : "bg-surface",
              )}
            >
              <EyeOff size={16} />
              숨기기{board.hidden.length > 0 && ` ${board.hidden.length}`}
            </button>
          </DropZone>
          <button
            type="button"
            onClick={() => void act({ type: "addWindow" })}
            className="inline-flex h-9 cursor-pointer items-center gap-xs rounded-md bg-surface px-sm text-label-bold text-link"
          >
            <Plus size={16} />
            window 추가
          </button>
        </div>
      </div>

      {showHidden && (
        <DropZone
          target={{ kind: "hidden" }}
          onDrop={drop}
          className="flex flex-col gap-sm rounded-xl border border-dashed border-label-400 p-compact"
        >
          <p className="text-label-bold text-muted">숨긴 창</p>
          {board.hidden.length > 0 ? (
            <div className="grid grid-cols-2 gap-sm lg:grid-cols-4">
              {board.hidden.map((session) => (
                <CardFace
                  key={session.sessionId}
                  title={session.title}
                  session={session}
                  now={now}
                  source={{ kind: "session", id: session.sessionId }}
                  hint={STATE_STYLE[session.state].label}
                />
              ))}
            </div>
          ) : (
            <p className="text-label text-label-300">숨긴 창이 없어요. 새로 연 창은 여기에 먼저 들어와요.</p>
          )}
        </DropZone>
      )}

      {board.windows.length === 0 && !showHidden && (
        <p className="text-body-md text-muted">
          {board.hidden.length > 0
            ? "window 를 추가하고 숨긴 창이나 할 일을 칸에 끌어다 놓아 보세요."
            : "열려 있는 Claude Code 창이 없어요."}
        </p>
      )}

      {board.windows.map((window) => (
        <div
          key={window.number}
          className="flex flex-col gap-sm rounded-xl border border-label-500 bg-surface p-compact"
        >
          <div className="flex items-center justify-between">
            <p className="text-label-bold text-label-200">window {window.number}</p>
            <WindowSettings
              panes={window.panes}
              onPanes={(panes) => void act({ type: "setPanes", window: window.number, panes })}
              onRemove={() => void act({ type: "removeWindow", window: window.number })}
            />
          </div>
          <div className={cn("flex gap-sm", PANE_LAYOUT_CLASS[paneLayout ?? "auto"])}>
            {window.cells.map((cell) => (
              <DropZone
                key={cell.pane}
                target={{ kind: "cell", window: window.number, pane: cell.pane }}
                onDrop={drop}
                className="min-h-20 min-w-0 flex-1"
              >
                <Cell window={window.number} cell={cell} now={now} />
              </DropZone>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
