/** className 을 조건부로 이어 붙이는 작은 유틸. (falsy 값은 버린다) */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
