"use client";

import { writeCardSource } from "@/lib/card-drag";

/*
 * 오늘 할 일 카드를 끌 수 있게 감싼다. 위쪽 터미널 현황판의 칸에 놓으면 그 칸에 올라간다
 * (데일리 노트 줄에 window·pane 태그가 붙는다). 끌어 놓기는 마우스 전용이라 폰에서는 그냥 카드다.
 */
export function DraggableTodo({ line, title, children }: { line: number; title: string; children: React.ReactNode }) {
  return (
    <div
      draggable
      onDragStart={(e) => writeCardSource(e, { kind: "todo", line, title })}
      className="cursor-grab active:cursor-grabbing"
    >
      {children}
    </div>
  );
}
