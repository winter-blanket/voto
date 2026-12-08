import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DailyNoteWatcher } from "@/components/DailyNoteWatcher";
import { DraggableTodo } from "@/components/DraggableTodo";
import { MonthlyCalendar } from "@/components/MonthlyCalendar";
import { TerminalStatus } from "@/components/TerminalStatus";
import { TodoBacklog } from "@/components/TodoBacklog";
import { TodayDropZone } from "@/components/TodayDropZone";
import { TodoCard } from "@/components/TodoCard";
import { formatDate, logicalToday, readDailyTodos, readMonthlyRecord } from "@/lib/daily-note";
import { TokenCalendar } from "@/components/TokenCalendar";
import { cn } from "@/lib/cn";
import { readMonthlyPhotos } from "@/lib/photos-store";
import { readBoard } from "@/lib/terminal-board-store";
import { readTodoFile } from "@/lib/todo-file";
import { readMonthlyTokens } from "@/lib/token-usage-store";
import { SetupNotice } from "@/components/SetupNotice";
import { votoConfigState } from "@/lib/voto-config";

/*
 * 화면은 이것 하나다. 폰에서는 위에서부터 오늘 남은 할 일 → 그 달의 달력 → 오늘 완료한 할 일 순이다.
 * 오늘 손댈 일이 맨 위, 지나간 기록이 가운데, 오늘 끝낸 일이 맨 아래 — 시선 순서가 곧 시간 순서다.
 *
 * lg(1024px) 부터는 두 칸으로 갈라진다. 왼쪽은 폰에서 보던 그 기둥 그대로(오늘 할 일·달력·완료),
 * 오른쪽은 `para/todo.md` 의 전체 할 일이다. 넓은 화면에서는 오늘 집는 일 옆에 전체 목록을 같이
 * 두는 편이 낫다. 두 칸 폭은 똑같다(grid-cols-2) — 오늘 할 일 쪽이 좁으면 할 일 이름이 두 줄로
 * 꺾여 읽기 힘들고, 두 목록이 같은 규격이면 어느 쪽을 보든 눈이 같은 자리를 짚는다.
 * 폰·태블릿에서는 오른쪽 칸을 아예 그리지 않아 보이던 화면이 그대로다.
 *
 * 오늘 데일리 노트와 todo.md 를 매 요청마다 읽는다. DailyNoteWatcher 가 두 파일의 변경을 감지해
 * 스스로 새로고침하므로, 옵시디언·Voto 앱에서 고치면 손대지 않아도 화면이 따라온다.
 *
 * 프로젝트 이름은 카드 위 제목으로 두고, 그 아래에 할 일 하나당 카드 하나를 쌓는다.
 * 화면의 주인공은 할 일이라 할 일(body-lg-medium)을 그룹 제목(body-md-light)보다 크고 굵게 둔다.
 * window·pane 에 올린 할 일은 여기가 아니라 맨 위 현황판에 있다. 여기 남은 할 일은 끌어서
 * 현황판의 칸에 놓을 수 있다(DraggableTodo). 거꾸로 현황판 칸의 카드를 이 목록에 놓으면 할 일이
 * 태그를 떼고 여기로 돌아온다(TodayDropZone).
 *
 * 맨 위에는 한 줄을 통째로 쓰는 터미널 진행 현황판이 선다(TerminalStatus) — 터미널과 같은
 * window·pane 판에, 칸마다 그 자리에 올린 할 일과 거기서 도는 Claude Code 창을 카드 하나로 보여준다.
 * 두 칸 그리드 바깥에 따로 둬서 칸 나눔과 상관없이 늘 한 줄 전체를 차지한다.
 * 첫 화면은 서버에서 읽어 그리고, 그 뒤로는 컴포넌트가 스스로 2초마다 다시 묻는다.
 *
 * 달력이 보는 달은 ?month=YYYY-MM (기본값은 이번 달).
 * 달력은 두 가지로 본다 — ?view=tokens 면 '토큰으로 보기'(TokenCalendar), 없으면 '할일로 보기'.
 * 탭을 주소에 실어 두어 달을 넘겨도 보던 쪽이 그대로다.
 *
 * 데이터는 기기별 설정 파일(~/.config/voto/config.json)의 vault 폴더에서 읽는다. 설정이 없거나
 * 기록 폴더를 못 찾으면 화면 대신 설정 안내(SetupNotice)를 그린다.
 */
export const dynamic = "force-dynamic";

type CalendarView = "todos" | "tokens";

const VIEW_TABS: { view: CalendarView; label: string }[] = [
  { view: "todos", label: "할일로 보기" },
  { view: "tokens", label: "토큰으로 보기" },
];

/** YYYY-MM 을 delta 개월만큼 옮긴다. */
function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  return formatDate(new Date(year, m - 1 + delta, 1)).slice(0, 7);
}

function calendarHref(month: string, view: CalendarView): string {
  return view === "tokens" ? `/?month=${month}&view=tokens` : `/?month=${month}`;
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; view?: string }>;
}) {
  const config = votoConfigState();
  if (!config.ok) return <SetupNotice state={config} />;

  const now = new Date();
  const today = logicalToday(now);
  // 토큰은 끝난 날만 보여 준다 — 조회한 시점의 어제까지.
  const yesterday = formatDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));
  const { month: requested, view: requestedView } = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(requested ?? "") ? requested! : formatDate(today).slice(0, 7);
  const view: CalendarView = requestedView === "tokens" ? "tokens" : "todos";

  const [{ groups, finished }, days, photos, owners, board, tokens] = await Promise.all([
    readDailyTodos(today),
    readMonthlyRecord(month),
    readMonthlyPhotos(month),
    readTodoFile(),
    readBoard(),
    readMonthlyTokens(month, yesterday),
  ]);

  const [year, monthIndex] = month.split("-").map(Number);
  const empty = groups.length === 0 && finished.length === 0;

  return (
    <main className="flex flex-col gap-xl px-md py-lg">
      <DailyNoteWatcher />

      <TerminalStatus initial={board} serverNow={now.getTime()} />

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-2xl">
        <div className="flex flex-col gap-lg">
          {/*
            현황판 칸의 카드를 여기 놓으면 할 일이 태그를 떼고 목록으로 돌아온다. 제목까지 감싸 두어
            할 일이 모두 판에 올라가 목록이 비었을 때도 놓을 자리가 남는다.
          */}
          <TodayDropZone className="flex flex-col gap-md">
            {/* 두 칸이 갈라지는 넓은 화면에서만 칸 이름을 단다. 폰에서는 최상위 타이틀을 두지 않는다. */}
            <h2 className="hidden text-h2 text-foreground lg:block">오늘 할 일</h2>

            {empty && <p className="text-body-md text-muted">오늘 데일리 노트에 할 일이 없어요.</p>}

            {groups.length > 0 && (
              <div className="flex flex-col gap-lg">
                {groups.map((group) => (
                  <section key={group.project} className="flex flex-col gap-sm">
                    <h2 className="text-body-md-light text-foreground">{group.project}</h2>
                    <div className="flex flex-col gap-sm">
                      {group.todos.map((todo, i) =>
                        todo.line === undefined ? (
                          <TodoCard key={i} todo={todo} />
                        ) : (
                          <DraggableTodo key={i} line={todo.line} title={todo.title}>
                            <TodoCard todo={todo} />
                          </DraggableTodo>
                        ),
                      )}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </TodayDropZone>

          <section className="mt-lg flex flex-col gap-sm">
            {/* 전체 할 일의 소속 탭과 같은 모양 — 고른 탭만 아래 선이 굵고 진하다. */}
            <div role="tablist" aria-label="달력 보기" className="flex border-b border-label-500">
              {VIEW_TABS.map((tab) => {
                const active = tab.view === view;
                return (
                  <Link
                    key={tab.view}
                    href={calendarHref(month, tab.view)}
                    role="tab"
                    aria-selected={active}
                    scroll={false}
                    className={cn(
                      "-mb-px border-b-2 px-md py-sm",
                      active
                        ? "border-primary text-body-md-bold text-foreground"
                        : "border-transparent text-body-md text-muted",
                    )}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>

            <nav className="flex items-center justify-between">
              <Link
                href={calendarHref(shiftMonth(month, -1), view)}
                aria-label="지난 달"
                className="flex size-10 items-center justify-center rounded-md text-label-100"
              >
                <ChevronLeft size={20} />
              </Link>
              <p className="text-body-lg-bold text-foreground">
                {year}년 {monthIndex}월
              </p>
              <Link
                href={calendarHref(shiftMonth(month, 1), view)}
                aria-label="다음 달"
                className="flex size-10 items-center justify-center rounded-md text-label-100"
              >
                <ChevronRight size={20} />
              </Link>
            </nav>

            {view === "tokens" ? (
              <TokenCalendar month={month} days={tokens.days} scale={tokens.scale} today={formatDate(today)} />
            ) : (
              <MonthlyCalendar
                month={month}
                days={days}
                byDate={Object.fromEntries(photos)}
                today={formatDate(today)}
              />
            )}
          </section>

          {finished.length > 0 && (
            // 섹션 사이 간격(gap-lg)에 한 번 더 얹어, 끝난 할 일이 앞의 것들과 확실히 갈라지게 한다.
            <section className="mt-lg flex flex-col gap-sm">
              <h2 className="text-h2 text-foreground">완료 할 일</h2>
              <div className="flex flex-col gap-sm">
                {finished.map((todo, i) => (
                  <TodoCard key={i} todo={todo} />
                ))}
              </div>
            </section>
          )}
        </div>

        {/* 오른쪽 칸 — 넓은 화면 전용. 폰에서는 왼쪽 기둥만 보이던 그대로다. */}
        <aside className="hidden lg:flex lg:flex-col lg:gap-md">
          <h2 className="text-h2 text-foreground">전체 할 일</h2>
          <TodoBacklog owners={owners} />
        </aside>
      </div>
    </main>
  );
}
