"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";

/*
 * 할 일 이름을 클립보드에 복사하는 작은 아이콘 버튼. 할 일 카드 제목 옆에 붙는다.
 * 미룸 카운트(+N)·window·pane 태그는 빼고 순수 이름만 복사한다 — 터미널에 붙여 넣어 쓰는 용도다.
 * 복사되면 잠깐 체크 아이콘으로 바뀌어 눌렸다는 것만 알린다(토스트는 두지 않는다).
 *
 * navigator.clipboard 는 보안 컨텍스트(localhost·ngrok HTTPS)에서만 열린다. 그 밖(LAN IP 등)에서는
 * 숨긴 textarea + execCommand 로 대신한다.
 */
const COPIED_MS = 1500;

/*
 * 아이콘 크기는 글자 크기를 따르지 않고 고정한다 — 현황판 window 설정 톱니(18px)와 눈으로 같아 보이는
 * 크기다. Copy 는 두 사각형이 24 격자를 꽉 채워 톱니보다 커 보이므로 같은 18 이 아니라 한 단계 작게 둔다.
 */
const ICON_SIZE = 15;

async function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  document.execCommand("copy");
  area.remove();
}

export function CopyTitleButton({ title, className }: { title: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <button
      type="button"
      aria-label={copied ? "복사됨" : "할 일 이름 복사"}
      title={copied ? "복사됨" : "할 일 이름 복사"}
      // 카드가 끌 수 있는 면이라, 버튼을 잡고 끌기 시작해도 카드가 딸려 가지 않게 한다.
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await copyText(title);
          setCopied(true);
        } catch {
          // 권한 거부 등 — 조용히 넘긴다. 아이콘이 바뀌지 않는 것으로 실패가 드러난다.
        }
      }}
      className={cn(
        "inline-flex h-[1lh] shrink-0 cursor-pointer items-center justify-center opacity-60 hover:opacity-100",
        className,
      )}
    >
      {copied ? <Check size={ICON_SIZE} aria-hidden /> : <Copy size={ICON_SIZE} aria-hidden />}
    </button>
  );
}
