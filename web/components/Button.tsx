import { cn } from "@/lib/cn";

/*
 * 버튼 — docs/design-system/design.md 의 button-primary / button-secondary 토큰을 구현한다.
 * - 높이 52px, radius 24px(xl), body-md-bold(굵게).
 * - 한 화면에는 primary 버튼을 하나만 둔다. 나머지 행동은 secondary.
 * - hover 는 데스크톱 포인터에서만(터치엔 hover 없음), pressed 는 scale(0.98).
 */
type Variant = "primary" | "secondary";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
};

const base = cn(
  "inline-flex h-[52px] w-full items-center justify-center rounded-xl px-md text-body-md-bold",
  "transition active:scale-[0.98] [@media(hover:hover)]:cursor-pointer",
  "disabled:pointer-events-none disabled:bg-disabled disabled:text-muted",
);

const variants: Record<Variant, string> = {
  primary: "bg-primary text-surface [@media(hover:hover)]:hover:bg-primary-light",
  // secondary 는 흰(surface) 배경이라 hover 는 옅은 회색(label-600)으로.
  secondary: "bg-surface text-primary [@media(hover:hover)]:hover:bg-label-600",
};

export function Button({ variant = "primary", className, ...props }: ButtonProps) {
  return <button className={cn(base, variants[variant], className)} {...props} />;
}
