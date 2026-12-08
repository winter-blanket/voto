"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { cardKindType, readCardSource, requestBoardAction } from "@/lib/card-drag";

/*
 * 오늘 할 일 목록을 놓을 자리로 만든다. 위쪽 터미널 현황판 칸의 카드를 여기 놓으면 그 칸의 할 일이
 * window·pane 태그를 떼고 목록으로 돌아온다. 창은 칸에 그대로 남는다 — 창까지 빼려면 `숨기기` 에 놓는다.
 * 판의 칸에서 온 카드에만 반응하고, 목록의 할 일을 목록 안에서 끌 때는 테두리를 띄우지 않는다.
 * 조작은 현황판이 보낸다(requestBoardAction). 끌어 놓기는 마우스 전용이라 폰에서는 그냥 목록이다.
 */
export function TodayDropZone({ className, children }: { className?: string; children: React.ReactNode }) {
  const [over, setOver] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(cardKindType("cell"))) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(e) => {
        // 안쪽 카드 사이를 지날 때도 dragleave 가 뜬다 — 영역을 진짜 벗어날 때만 테두리를 지운다.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        const source = readCardSource(e);
        if (source?.kind !== "cell") return;
        e.preventDefault();
        setOver(false);
        requestBoardAction({ type: "move", from: source, to: { kind: "list" } });
      }}
      className={cn("rounded-lg", over && "ring-2 ring-primary ring-offset-4 ring-offset-background", className)}
    >
      {children}
    </div>
  );
}
