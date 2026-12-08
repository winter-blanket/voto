import { cn } from "@/lib/cn";

/*
 * 카드 — docs/design-system/design.md 의 card 토큰.
 * surface 배경, 안쪽 여백 12px(compact), 모서리는 스퀘어클(초타원).
 * 겉면(.squircle)이 테두리색, 그 위 1px 안쪽 면(.squircle-inner)이 흰 면이다 — globals.css 참고.
 * className 은 안쪽 면에 붙는다(내용 레이아웃용).
 */
/*
 * variant="accent" 는 '진행중' 카드용 — 면은 흰색 그대로 두고 테두리만 두껍고 어둡게 두른다.
 * 겉면·안쪽 면을 한 쌍으로 바꿔야 모서리에서 테두리 굵기가 어긋나지 않아 두 클래스를 함께 건다.
 */
type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  variant?: "default" | "accent";
};

export function Card({ className, children, variant = "default", ...props }: CardProps) {
  const accent = variant === "accent";

  return (
    <div className={cn("squircle", accent && "squircle-accent")} {...props}>
      <div
        className={cn("squircle-inner p-compact text-foreground", accent && "squircle-inner-accent", className)}
      >
        {children}
      </div>
    </div>
  );
}
