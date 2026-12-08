"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

/*
 * 화면 오른쪽에서 나오는 상세 서랍. 달력(할 일·토큰)에서 날짜를 누르면 연다.
 *
 * - `fixed` 로 화면 위를 덮는다. 뒤의 본문은 자리를 내주지 않아 배치가 흔들리지 않는다.
 * - 폭은 화면의 50% 로 시작하고, 왼쪽 가장자리를 끌어 바꾼다. 고른 폭은 화면 대비 비율로
 *   이 브라우저에만 기억한다(다른 화면 크기에서 열어도 같은 느낌이 되게).
 * - 폰처럼 좁은 화면에서는 50% 가 너무 좁아 최소 폭(MIN_WIDTH)을 지키고, 화면보다 넓어지지 않는다.
 * - 바깥을 누르거나 Escape 로 닫힌다(현황판 톱니 메뉴와 같은 규칙).
 *
 * 폭은 사람이 끌어 정하는 데이터라 토큰이 아니라 인라인 스타일로 준다.
 */
const DEFAULT_RATIO = 0.5;
const MIN_WIDTH = 360;
const STORAGE_KEY = "voto:drawer-ratio";

function savedRatio(): number {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY));
    return value > 0 && value <= 1 ? value : DEFAULT_RATIO;
  } catch {
    return DEFAULT_RATIO;
  }
}

function clampWidth(width: number, screen: number): number {
  return Math.min(screen, Math.max(Math.min(MIN_WIDTH, screen), width));
}

type Props = {
  /** 머리에 크게 적는 제목(날짜). 접근성 이름에도 쓴다. */
  title: string;
  label: string;
  onClose: () => void;
  children: React.ReactNode;
};

export function SideDrawer({ title, label, onClose, children }: Props) {
  const [ratio, setRatio] = useState(savedRatio);
  const [screen, setScreen] = useState(() => window.innerWidth);
  const dragging = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onResize = () => setScreen(window.innerWidth);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [onClose]);

  const width = clampWidth(ratio * screen, screen);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return;
    setRatio(clampWidth(screen - e.clientX, screen) / screen);
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return;
    dragging.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
    try {
      localStorage.setItem(STORAGE_KEY, String(ratio));
    } catch {
      // 저장소를 못 쓰면 이번에만 그 폭으로 둔다.
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-60 bg-black/40" onClick={onClose}>
      <div
        className="fixed inset-y-0 right-0 flex flex-col bg-surface shadow-float"
        style={{ width }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 끌어서 폭을 바꾸는 손잡이. 눈에 보이는 선은 가운데 1px, 잡히는 면은 그보다 넓다. */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="서랍 폭 조절"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="group absolute inset-y-0 -left-xs z-10 flex w-md cursor-col-resize touch-none justify-center"
        >
          <span className="h-full w-px bg-label-500 group-hover:bg-primary" />
        </div>

        <header className="flex items-center justify-between px-md pt-md">
          <p className="text-h3 text-foreground">{title}</p>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="flex size-10 cursor-pointer items-center justify-center rounded-md text-label-100"
          >
            <X size={20} />
          </button>
        </header>

        <div className="flex flex-1 flex-col gap-md overflow-y-auto p-md">{children}</div>
      </div>
    </div>
  );
}
