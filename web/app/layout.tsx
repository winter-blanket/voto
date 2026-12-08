import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Voto",
  description: "로컬 마크다운으로 관리하는 할 일·데일리 노트·기록을 웹에서 봅니다.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

/*
 * 폰·태블릿에서는 본문을 폰 폭(max-w-mobile)으로 가두고, 남는 좌우는 한 톤 어두운 바탕(label-600)으로
 * 둬서 가운데 기둥이 폰 화면처럼 읽히게 한다. 바탕색 전환은 sm(640px) 부터다 — 폰에서는 지금 보이던
 * 그대로여야 하므로 바꾸지 않는다.
 *
 * lg(1024px) 부터는 폭을 max-w-wide(72rem)로 풀어 준다. 홈 화면이 거기서 두 칸(오늘 할 일+달력 /
 * 전체 할 일)으로 갈라지기 때문이다 — 가두는 폭만 여기서 넓히고, 칸을 나누는 일은 화면이 한다.
 * 자체 폭이 있는 화면(/design-system 의 max-w-content)은 영향을 받지 않는다.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-dvh bg-background sm:bg-label-600">
        <div className="mx-auto min-h-dvh w-full max-w-mobile bg-background lg:max-w-wide">
          {children}
        </div>
      </body>
    </html>
  );
}
