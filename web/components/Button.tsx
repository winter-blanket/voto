import { cn } from "@/lib/cn";

/*
 * 버튼 — 공용 디자인 시스템의 wb-button.
 * 한 화면에는 primary 버튼을 하나만 둔다(정본 규칙). 나머지 행동은 secondary.
 * primary 는 wb-level-primary(노랑 면 + on-primary 글자), secondary 는 wb-level-2(반투명 면).
 */
type Variant = "primary" | "secondary";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
};

const variants: Record<Variant, string> = {
  primary: "wb-surface wb-level-primary",
  secondary: "wb-surface wb-level-2",
};

export function Button({ variant = "primary", className, ...props }: ButtonProps) {
  return <button className={cn("wb-button is-lg w-full", variants[variant], className)} {...props} />;
}
