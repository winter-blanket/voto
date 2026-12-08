import { cn } from "@/lib/cn";

/*
 * 입력칸 — docs/design-system/design.md 의 input 토큰.
 * 흰 배경 + border, 높이 52px, radius 10px(md), body-lg. placeholder 는 muted.
 */
type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, ...props }: InputProps) {
  return (
    <input
      className={cn(
        "h-[52px] w-full rounded-md border border-label-500 bg-surface px-md text-body-lg text-foreground",
        "placeholder:text-muted focus:border-primary focus:outline-none",
        className,
      )}
      {...props}
    />
  );
}
