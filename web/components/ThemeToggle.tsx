"use client";

import { useSyncExternalStore } from "react";

/*
 * 밝은/어두운 테마 스위치 — 화면 오른쪽 아래에 떠 있는 버튼 하나.
 * 누르면 반대 테마로 바뀌고 브라우저(localStorage)에 기억한다. 한 번도 안 눌렀으면 기기 설정을 따른다(layout.tsx 의 스크립트).
 * 현재 테마는 <html data-theme> 가 기준이다. 버튼은 지금 보이는 테마가 아니라 눌렀을 때 갈 테마를 보여 준다.
 */
const STORAGE_KEY = "argo-theme";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const getTheme = () => document.documentElement.dataset.theme ?? "light";
const getServerTheme = () => "light";

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme);
  const next = theme === "dark" ? "light" : "dark";

  function toggle() {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 저장소를 못 쓰면 이번 방문에만 적용된다.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={next === "dark" ? "어두운 테마로 바꾸기" : "밝은 테마로 바꾸기"}
      title={next === "dark" ? "어두운 테마" : "밝은 테마"}
      suppressHydrationWarning
      className="wb-surface wb-level-2 wb-button is-icon fixed right-md bottom-md z-50"
    >
      <span className="wb-icon" aria-hidden="true" suppressHydrationWarning>
        {next === "dark" ? "🌙" : "☀️"}
      </span>
    </button>
  );
}
