"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/*
 * 화면이 읽는 마크다운(오늘 데일리 노트, para/todo.md)이 바뀌면 화면을 알아서 새로고침한다.
 * 둘 다 웹 밖(설정의 기록 폴더)에 있어 Next 의 HMR 이 감시하지 않으므로,
 * /api/daily-note/version 을 주기적으로 물어보고 값(날짜·두 파일의 수정 시각)이 달라지면
 * router.refresh() 한다.
 *
 * 모바일 사파리는 탭이 백그라운드로 가면 타이머를 멈추므로, 화면이 다시 보이는 순간에도 한 번 확인한다.
 * router.refresh() 는 서버 컴포넌트만 다시 받아오므로 스크롤 위치가 유지된다(전체 새로고침 아님).
 */
const POLL_MS = 3000;

export function DailyNoteWatcher() {
  const router = useRouter();
  const seen = useRef<string | null>(null);

  useEffect(() => {
    let stopped = false;

    const check = async () => {
      try {
        const res = await fetch("/api/daily-note/version", { cache: "no-store" });
        if (!res.ok) return;

        const { date, mtime, todo } = (await res.json()) as {
          date: string;
          mtime: number;
          todo: number;
        };
        const version = `${date}:${mtime}:${todo}`;

        // 첫 확인은 기준값만 잡는다. 이후 값이 달라지면 그때 새로고침.
        if (seen.current === null) {
          seen.current = version;
          return;
        }
        if (seen.current !== version && !stopped) {
          seen.current = version;
          router.refresh();
        }
      } catch {
        // 서버가 잠깐 죽었거나 네트워크가 끊긴 경우 — 다음 차례에 다시 시도한다.
      }
    };

    void check();
    const timer = setInterval(check, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  return null;
}
