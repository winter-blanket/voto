import { cn } from "@/lib/cn";

/*
 * 카드 — 공용 디자인 시스템의 wb-card(흰 면, 모서리 radius-card).
 * 목록에 촘촘히 놓이므로 안쪽 여백은 정본 기본(24)보다 좁은 12(compact)로 둔다.
 * variant="accent" 는 '진행중' 카드용 — 면은 그대로 두고 안쪽으로 두꺼운 테두리를 둘러 지금 손대는 것임을 드러낸다.
 */
type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  variant?: "default" | "accent";
};

export function Card({ className, children, variant = "default", ...props }: CardProps) {
  return (
    <div
      className={cn(
        "wb-card p-compact",
        variant === "accent" && "outline-2 -outline-offset-2 outline-label-200",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
