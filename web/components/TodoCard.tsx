import { Card } from "@/components/Card";
import { CopyTitleButton } from "@/components/CopyTitleButton";
import { cn } from "@/lib/cn";
import type { Todo } from "@/lib/daily-note";
import { firstSlot } from "@/lib/pane-slot";

/*
 * 할 일 하나 = 카드 하나. 보여주기만 하는 화면이라 체크박스 같은 조작 UI 는 두지 않는다.
 * 완료·취소한 할 일은 흐린 글씨로 구분한다(취소선은 쓰지 않는다).
 * 미룸 카운트(+N)는 색만 다르고 타이포는 할 일 이름과 같다(부모에서 상속).
 */

/*
 * Voto 앱에서 이 할 일이 놓인 자리(window·pane)를 제목 앞에 원형 숫자로 붙인다.
 * 화면에서 고른 할 일을 앱의 어느 창 어느 pane 에서 집으면 되는지 바로 알게 하는 표시다.
 * 여러 자리에 올라가 있으면 정렬 기준과 같은 대표 자리(window → pane 순 첫째) 하나만 보인다.
 * 숫자를 읽는 것이 목적이 아니라 자리를 짚는 것이므로, 제목보다 작고 옅게 두어 이름을 가리지 않는다.
 *
 * corner-round 를 붙이는 이유 — globals.css 가 라운드를 쓰는 모든 요소에 스퀘어클 곡률을
 * 전역으로 씌운다. 그대로 두면 이 배지가 원이 아니라 둥근 사각형으로 그려진다.
 */
function SlotBadge({ value }: { value: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex size-[1.375em] shrink-0 items-center justify-center rounded-full border border-label-400 text-[0.7em] leading-none text-label-200 corner-round"
    >
      {value}
    </span>
  );
}

function TodoTitle({ todo, className, copyable = false }: { todo: Todo; className?: string; copyable?: boolean }) {
  const muted = todo.state !== "open";
  const slot = firstSlot(todo);

  return (
    <p className={cn("flex items-start gap-xs", muted ? "text-muted" : "text-foreground", className)}>
      {slot && (
        // 제목이 여러 줄이어도 배지는 첫 줄 옆에 머문다. 줄 높이 안에서 글자와 눈높이를 맞춘다.
        <span className="flex h-[1lh] shrink-0 items-center gap-[0.15em]">
          <SlotBadge value={slot.window} />
          <SlotBadge value={slot.pane} />
        </span>
      )}
      <span className="flex-1">
        {todo.postponed > 0 && <span className="mr-xs text-primary">+{todo.postponed}</span>}
        {todo.title}
      </span>
      {copyable && <CopyTitleButton title={todo.title} className="text-label-300" />}
    </p>
  );
}

/*
 * 제목 줄 오른쪽 끝에 이름 복사 버튼(CopyTitleButton)을 단다. 하위 할 일에는 달지 않는다 —
 * 줄마다 아이콘이 늘어서면 읽기 전용 목록이 조작 화면처럼 보인다.
 */
/** 카드 껍데기 없는 할 일 본문. 여러 할 일을 한 카드에 묶어 그릴 때 쓴다. */
export function TodoBody({ todo }: { todo: Todo }) {
  return (
    <div className="flex flex-col gap-sm">
      <TodoTitle todo={todo} className="text-body-lg-medium" copyable />

      {todo.children.length > 0 && (
        <ul className="flex flex-col gap-xs">
          {todo.children.map((child, i) => (
            <li key={i} className="flex gap-sm">
              <span className="text-body-lg text-label-400">·</span>
              <TodoTitle todo={child} className="text-body-lg-medium" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TodoCard({ todo }: { todo: Todo }) {
  return (
    <Card>
      <TodoBody todo={todo} />
    </Card>
  );
}
