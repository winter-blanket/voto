"use client";

import { cn } from "@/lib/cn";

/*
 * 월간 기록의 달력 판. 할 일 탭과 사진 탭이 같은 판을 써서 크기·간격이 어긋나지 않게 한다.
 * 칸 안에 무엇을 그릴지는 쓰는 쪽이 정하고, 여기서는 칸 크기·요일 머리글·첫 주 빈 칸만 책임진다.
 */
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export type CalendarCell = {
  /** YYYY-MM-DD */
  date: string;
  day: number;
  isSelected: boolean;
  isToday: boolean;
};

type Props = {
  /** YYYY-MM */
  month: string;
  /** 오늘 날짜(YYYY-MM-DD). 이 달이 아니면 아무 칸도 표시되지 않는다. */
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
  isDisabled?: (date: string) => boolean;
  cellClassName?: (cell: CalendarCell) => string;
  cellLabel?: (cell: CalendarCell) => string;
  renderCell: (cell: CalendarCell) => React.ReactNode;
};

export function CalendarGrid({
  month,
  today,
  selected,
  onSelect,
  isDisabled,
  cellClassName,
  cellLabel,
  renderCell,
}: Props) {
  const [year, monthIndex] = month.split("-").map(Number);
  const firstWeekday = new Date(year, monthIndex - 1, 1).getDay();
  const dayCount = new Date(year, monthIndex, 0).getDate();
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: dayCount }, (_, i) => i + 1),
  ];

  return (
    <div className="grid grid-cols-7 gap-xs">
      {WEEKDAYS.map((w) => (
        <div key={w} className="py-xs text-center text-label text-muted">
          {w}
        </div>
      ))}

      {cells.map((day, i) => {
        if (day === null) return <div key={`blank-${i}`} />;

        const date = `${month}-${String(day).padStart(2, "0")}`;
        const cell: CalendarCell = {
          date,
          day,
          isSelected: date === selected,
          isToday: date === today,
        };

        return (
          <button
            key={date}
            type="button"
            aria-label={cellLabel?.(cell) ?? `${day}일`}
            aria-pressed={cell.isSelected}
            disabled={isDisabled?.(date) ?? false}
            onClick={() => onSelect(date)}
            className={cn(
              "relative flex aspect-square flex-col items-center justify-center gap-xs overflow-hidden rounded-md",
              "[@media(hover:hover)]:not-disabled:cursor-pointer",
              cellClassName?.(cell),
            )}
          >
            {renderCell(cell)}
          </button>
        );
      })}
    </div>
  );
}
