"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { CalendarGrid } from "@/components/CalendarGrid";
import { Card } from "@/components/Card";
import { SideDrawer } from "@/components/SideDrawer";
import { TodoCard } from "@/components/TodoCard";
import { cn } from "@/lib/cn";
import type { DayRecord } from "@/lib/daily-note";
import { formatFocusHours, totalFocusMinutes, type FocusSession } from "@/lib/focus-log";
import {
  formatTakenAt,
  nextRotation,
  photoRotation,
  placeLabel,
  type Photo,
  type PhotoRotation,
} from "@/lib/photos";

/*
 * 한 달치 사진과 완료한 할 일을 달력 한 판에서 함께 본다.
 *
 * 칸 모양은 네 가지다.
 * - 사진 O, 완료 O: 사진 위에 반투명 검정을 깔고 날짜·완료수를 흰색으로.
 * - 사진 O, 완료 X: 위쪽에만 옅은 띠를 깔아 날짜만 읽히게(완료가 있는 날과 한눈에 갈린다).
 * - 사진 X, 완료 O: 흰 카드에 검정 날짜, 빨간 완료수.
 * - 둘 다 없음: 카드 없이 옅은 날짜만. 눌러서 사진은 올릴 수 있다.
 *
 * 완료수 밑에는 그날 끝낸 집중 시간의 합(`3.5시간`)을 적는다 — Voto 맥 앱 뽀모도로의 `# 오늘 집중` 기록.
 *
 * 날짜를 누르면 오른쪽에서 상세 서랍(SideDrawer)이 나온다 — 사진, 그날 완료한 할 일, 집중 기록.
 * 사진 목록은 서버 컴포넌트가 파일시스템에서 읽으므로, 바뀌면 router.refresh() 로 다시 받는다.
 */
type Props = {
  /** YYYY-MM */
  month: string;
  /** 완료 기록이 있는 날만 담긴다. */
  days: DayRecord[];
  byDate: Record<string, Photo[]>;
  /** 오늘 날짜(YYYY-MM-DD) */
  today: string;
};

type UploadResponse = { photos: Photo[]; failed: { name: string; message: string }[] };

/** 지금 무엇을 하고 있는지. 버튼을 잠그는 데 더해, 어느 버튼이 도는지 가른다. */
type Busy = null | "upload" | "rotate" | "remove";

/*
 * 사람이 손으로 돌린 각도를 화면에 얹는다. 사진 자리는 달력 칸도 서랍도 정사각형이라
 * 90도씩 돌려도 판이 흔들리지 않는다.
 *
 * 각도는 디자인 토큰이 아니라 사진마다 다른 데이터라 인라인 스타일로 준다.
 * Tailwind 유틸(rotate-90 등)로 주면 그 클래스가 스타일시트에 만들어져 있어야 하는데,
 * 화면을 미리 열어 둔 브라우저는 낡은 스타일시트를 들고 있을 수 있다 —
 * 그러면 클래스는 붙는데 아무 일도 일어나지 않는다.
 */
function rotationStyle(deg: PhotoRotation) {
  return deg === 0 ? undefined : { transform: `rotate(${deg}deg)` };
}

export function MonthlyCalendar({ month, days, byDate, today }: Props) {
  const router = useRouter();
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState<Busy>(null);
  // 업로드·삭제 실패를 같은 자리에 짧게 보여준다 — 서랍을 새로 열거나 닫으면 지운다.
  const [sheetError, setSheetError] = useState<string | null>(null);
  // 회전은 누르는 즉시 화면에 얹고, 서버 응답으로 확정한다 — 왕복을 기다리며 멈춰 있지 않게.
  const [turned, setTurned] = useState<Record<string, PhotoRotation>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  const doneByDate = new Map(days.map((d) => [d.date, d.done]));
  const doneOf = (date: string) => doneByDate.get(date) ?? [];
  const focusByDate = new Map(days.map((d) => [d.date, d.focus]));
  const focusOf = (date: string) => focusByDate.get(date) ?? [];
  const focusMinutesOf = (date: string) => totalFocusMinutes(focusOf(date));

  const photos = openDate ? (byDate[openDate] ?? []) : [];
  const current = photos[Math.min(index, photos.length - 1)];
  const openDone = openDate ? doneOf(openDate) : [];
  const openFocus = openDate ? focusOf(openDate) : [];

  const rotationOf = (photo: Photo): PhotoRotation =>
    turned[`${photo.month}/${photo.file}`] ?? photoRotation(photo);

  function open(date: string) {
    setOpenDate(date);
    setIndex(0);
    setSheetError(null);
  }

  function close() {
    setOpenDate(null);
    setSheetError(null);
  }

  // 업로드 때 지명 조회에 실패한 사진은 서랍을 열 때 한 번 더 시도한다.
  useEffect(() => {
    if (current?.placeStatus !== "failed") return;
    fetch(`/api/photos/${current.month}/${current.file}/place`, { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => body?.place && router.refresh())
      .catch(() => {});
  }, [current, router]);

  async function upload(files: FileList | null) {
    if (!files?.length || !openDate) return;

    const form = new FormData();
    form.append("date", openDate);
    for (const file of files) form.append("files", file);

    setBusy("upload");
    setSheetError(null);
    try {
      const res = await fetch("/api/photos", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as UploadResponse | { error: string } | null;

      if (res.status === 400) {
        setSheetError((body as { error?: string })?.error ?? "사진을 올리지 못했어요.");
      } else if (body && "photos" in body) {
        if (body.photos.length === 0) {
          setSheetError("사진을 올리지 못했어요.");
        } else if (body.failed.length > 0) {
          setSheetError(`${files.length}장 중 ${body.failed.length}장을 올리지 못했어요.`);
        }
        if (body.photos.length > 0) router.refresh();
      } else {
        setSheetError("사진을 올리지 못했어요.");
      }
    } catch {
      // fetch 자체가 실패(네트워크 끊김 등)해도 조용히 묻히지 않고 같은 자리에 알린다.
      setSheetError("사진을 올리지 못했어요.");
    } finally {
      setBusy(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function rotate(delta: 90 | -90) {
    if (!current) return;

    const key = `${current.month}/${current.file}`;
    const before = rotationOf(current);
    setTurned((m) => ({ ...m, [key]: nextRotation(before, delta) }));
    setBusy("rotate");
    setSheetError(null);

    try {
      const res = await fetch(`/api/photos/${current.month}/${current.file}/rotate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delta }),
      });
      if (!res.ok) throw new Error("rotate failed");

      // 서버가 사이드카에 확정한 각도로 맞춘다(delta 0 은 값 검증 겸 정규화).
      const body = (await res.json().catch(() => null)) as { rotate?: unknown } | null;
      setTurned((m) => ({ ...m, [key]: nextRotation(body?.rotate, 0) }));
      router.refresh();
    } catch {
      setTurned((m) => ({ ...m, [key]: before }));
      setSheetError("사진을 돌리지 못했어요.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!current) return;

    setBusy("remove");
    setSheetError(null);
    try {
      const res = await fetch(`/api/photos/${current.month}/${current.file}`, { method: "DELETE" });
      if (!res.ok) {
        setSheetError("사진을 지우지 못했어요.");
        return;
      }
      setIndex((i) => Math.max(0, i - 1));
      router.refresh();
    } catch {
      setSheetError("사진을 지우지 못했어요.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-sm">
      <CalendarGrid
        month={month}
        today={today}
        selected={openDate}
        onSelect={open}
        cellLabel={({ date, day }) => {
          const shot = byDate[date]?.length ?? 0;
          const done = doneOf(date).length;
          const focus = formatFocusHours(focusMinutesOf(date));
          return [`${day}일`, shot > 0 && `사진 ${shot}장`, done > 0 && `완료 ${done}개`, focus && `집중 ${focus}`]
            .filter(Boolean)
            .join(", ");
        }}
        cellClassName={({ date, isToday }) =>
          cn(
            // 사진·완료·집중 기록이 있는 날만 카드로 세운다. 빈 날은 배경 없이 날짜만.
            Boolean(byDate[date]?.length || doneOf(date).length || focusMinutesOf(date)) && "bg-surface",
            isToday && "outline outline-primary",
          )
        }
        renderCell={({ date, day }) => {
          const cover = byDate[date]?.[0];
          const count = doneOf(date).length;
          const hours = formatFocusHours(focusMinutesOf(date));

          return (
            <>
              {cover && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.url}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover"
                    style={rotationStyle(rotationOf(cover))}
                  />
                  {count > 0 || hours ? (
                    /*
                     * 흰 숫자가 밝은 사진에 묻히지 않을 만큼 덮는다.
                     * 회전 각도와 같은 이유로 인라인 스타일이다 — 새로 만든 유틸 클래스는
                     * 화면을 열어 둔 브라우저의 낡은 스타일시트에 없을 수 있다.
                     */
                    <div className="absolute inset-0" style={{ backgroundColor: "rgb(0 0 0 / 0.6)" }} />
                  ) : (
                    // 완료가 없으면 날짜만 읽히면 되니 위쪽에만 띠를 깐다.
                    <div className="absolute inset-x-0 top-0 h-1/2 bg-linear-to-b from-black/50 to-transparent" />
                  )}
                </>
              )}

              <span
                className={cn(
                  "absolute top-xs left-xs text-label-light",
                  cover ? "text-surface" : count > 0 || hours ? "text-foreground" : "text-label-400",
                )}
              >
                {day}
              </span>

              {/*
                relative 가 없으면 사진과 반투명 검정(둘 다 absolute)에 가려 보이지 않는다 —
                브라우저는 자리를 잡은(positioned) 요소를 흐름 속 요소보다 위에 그린다.
              */}
              <span
                className={cn(
                  "relative text-label-bold",
                  count === 0 && "invisible",
                  cover ? "text-surface" : "text-primary",
                )}
              >
                {count}
              </span>

              {/*
                칸 아래쪽에 따로 띄운다. 흐름에 넣으면 완료수와 한 덩어리로 가운데 정렬돼 완료수가 위로 밀린다.
                날짜(왼쪽 위)와 같은 여백(xs)으로 아래에 붙인다.
                아래 여백은 회전 각도와 같은 이유로 인라인 스타일이다 — `bottom-xs` 가 없는 낡은
                스타일시트를 든 탭에서는 집중 시간이 칸 가운데로 떨어져 완료수와 겹쳤다.
                `lg` 미만에서는 그리지 않는다 — 기둥이 폰 폭이라 칸이 48~57px 뿐이어서 완료수와
                겹친다. 그 폭에서는 날짜를 눌러 서랍의 `이날 집중 기록` 으로 본다.
              */}
              {hours && (
                <span
                  className={cn(
                    "absolute inset-x-0 hidden text-center text-label lg:block",
                    cover ? "text-surface" : "text-muted",
                  )}
                  style={{ bottom: "var(--spacing-xs)" }}
                >
                  {hours}
                </span>
              )}
            </>
          );
        }}
      />

      {openDate && (
        <SideDrawer title={openDate} label={`${openDate} 기록`} onClose={close}>
            {current ? (
              <>
                <div className="relative flex items-center justify-center">
                  {/* 원본 비율과 상관없이 1:1 로 잘라 보여준다 — 세로 사진이 서랍을 길게 늘이지 않는다. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={current.url}
                    alt={`${openDate} 사진 ${index + 1}`}
                    className="aspect-square w-full max-w-[60dvh] rounded-md object-cover"
                    style={rotationStyle(rotationOf(current))}
                  />

                  {photos.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="이전 사진"
                        disabled={index === 0}
                        onClick={() => setIndex((i) => i - 1)}
                        className="absolute left-xs flex size-10 cursor-pointer items-center justify-center rounded-full bg-black/40 text-surface disabled:invisible"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        aria-label="다음 사진"
                        disabled={index >= photos.length - 1}
                        onClick={() => setIndex((i) => i + 1)}
                        className="absolute right-xs flex size-10 cursor-pointer items-center justify-center rounded-full bg-black/40 text-surface disabled:invisible"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </div>

                <p className="text-body-md text-muted">
                  {formatTakenAt(current.takenAt)} · {placeLabel(current)}
                </p>

                {photos.length > 1 && (
                  <div className="flex justify-center gap-xs">
                    {photos.map((photo, i) => (
                      <span
                        key={photo.file}
                        className={cn(
                          "size-2 rounded-full",
                          i === index ? "bg-primary" : "bg-label-500",
                        )}
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="py-lg text-center text-body-md text-muted">아직 사진이 없어요.</p>
            )}

            {sheetError && <p className="text-body-md text-danger">{sheetError}</p>}

            <footer className="flex items-center justify-between gap-sm">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => fileInput.current?.click()}
                className="flex cursor-pointer items-center gap-xs rounded-md bg-primary px-md py-sm text-body-md-bold text-surface disabled:opacity-50"
              >
                {busy === "upload" ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Plus size={18} />
                )}
                {busy === "upload" ? "올리는 중" : "추가"}
              </button>

              {current && (
                <div className="flex items-center gap-xs">
                  <button
                    type="button"
                    aria-label="왼쪽으로 90도 회전"
                    disabled={busy !== null}
                    onClick={() => rotate(-90)}
                    className="flex size-10 cursor-pointer items-center justify-center rounded-md text-label-100 disabled:opacity-50"
                  >
                    <RotateCcw size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="오른쪽으로 90도 회전"
                    disabled={busy !== null}
                    onClick={() => rotate(90)}
                    className="flex size-10 cursor-pointer items-center justify-center rounded-md text-label-100 disabled:opacity-50"
                  >
                    <RotateCw size={18} />
                  </button>
                </div>
              )}

              {current && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={remove}
                  className="flex cursor-pointer items-center gap-xs rounded-md px-md py-sm text-body-md text-danger disabled:opacity-50"
                >
                  <Trash2 size={18} />
                  삭제
                </button>
              )}
            </footer>

            <section className="flex flex-col gap-sm">
              <h2 className="text-body-lg-bold text-foreground">이날 완료한 할 일</h2>

              {openDone.length > 0 ? (
                <div className="flex flex-col gap-sm">
                  {openDone.map((todo, i) => (
                    <TodoCard key={i} todo={todo} />
                  ))}
                </div>
              ) : (
                <p className="text-body-md text-muted">완료한 할 일이 없어요.</p>
              )}
            </section>

            <FocusLog sessions={openFocus} />

            <input
              ref={fileInput}
              type="file"
              accept="image/*,.heic,.HEIC"
              multiple
              hidden
              onChange={(e) => upload(e.target.files)}
            />
        </SideDrawer>
      )}
    </div>
  );
}

/*
 * 서랍 맨 아래 '이날 집중 기록'. 구간마다 카드 하나 — 시각·구분·길이, 집중이면 그때 pane 에 올라와 있던 할 일.
 * 휴식 카드는 흐린 글씨로 두어 집중 카드가 먼저 읽히게 한다. 아직 도는 구간은 길이 대신 `진행 중`.
 */
function FocusLog({ sessions }: { sessions: FocusSession[] }) {
  const total = formatFocusHours(totalFocusMinutes(sessions));
  const focusCount = sessions.filter((s) => s.kind === "focus" && s.minutes !== null).length;

  return (
    <section className="flex flex-col gap-sm">
      <div className="flex items-baseline justify-between gap-sm">
        <h2 className="text-body-lg-bold text-foreground">이날 집중 기록</h2>
        {total && (
          <p className="text-body-md text-muted">
            총 {total} · {focusCount}번
          </p>
        )}
      </div>

      {sessions.length > 0 ? (
        <div className="flex flex-col gap-sm">
          {sessions.map((s) => {
            const rest = s.kind === "rest";
            return (
              <Card key={`${s.start}-${s.kind}`} className="flex flex-col gap-xs">
                <div className={cn("flex items-baseline justify-between gap-sm", rest && "text-muted")}>
                  <p className="text-body-md-bold">
                    {s.start}–{s.end ?? ""} <span className="text-body-md">{rest ? "휴식" : "집중"}</span>
                  </p>
                  <p className="text-body-md">{s.minutes === null ? "진행 중" : `${s.minutes}분`}</p>
                </div>
                {s.todos.length > 0 && (
                  <ul className="flex flex-col text-body-md text-label-100">
                    {s.todos.map((title) => (
                      <li key={title}>{title}</li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <p className="text-body-md text-muted">집중 기록이 없어요.</p>
      )}
    </section>
  );
}
