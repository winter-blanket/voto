import { cn } from "@/lib/cn";

/*
 * 아이콘 버튼 — 아이콘 하나만 담는 정사각 탭 버튼.
 * - hovered/pressed 등 상태에 따른 디자인 변화는 없다. hover 시 커서만 pointer.
 * - size 가 정사각 탭 영역을 정한다(아이콘 자체 크기는 children 에서 지정).
 * - 아이콘 색 기본값은 label-100. 아이콘 요소를 children 으로 넣는다.
 */
type IconButtonSize = "sm" | "md" | "lg";

type IconButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: IconButtonSize;
};

const sizes: Record<IconButtonSize, string> = {
  sm: "h-9 w-9", // 36px
  md: "h-10 w-10", // 40px
  lg: "h-11 w-11", // 44px
};

export function IconButton({
  size = "md",
  type = "button",
  className,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center rounded-md text-label-100",
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}
