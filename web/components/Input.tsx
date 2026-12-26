import { cn } from "@/lib/cn";

/*
 * 입력칸 — 공용 디자인 시스템의 wb-text-field. 라벨·도움말이 없으면 입력칸만 그린다.
 * 오류일 때는 상위에서 is-error 와 aria-invalid 를 함께 건다(정본 규칙).
 */
type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, ...props }: InputProps) {
  return (
    <div className={cn("wb-text-field", className)}>
      <input {...props} />
    </div>
  );
}
