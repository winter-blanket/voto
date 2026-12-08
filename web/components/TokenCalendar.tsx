"use client";

import { useState } from "react";
import { CalendarGrid } from "@/components/CalendarGrid";
import { Card } from "@/components/Card";
import { SideDrawer } from "@/components/SideDrawer";
import { cn } from "@/lib/cn";
import {
  compactTokens,
  formatUsd,
  formatWeekly,
  levelOpacity,
  modelLabel,
  TOKEN_LEVELS,
  tokenLevel,
  type TokenDay,
  type TokenScale,
} from "@/lib/token-usage";

/*
 * 달력의 '토큰으로 보기'. 할 일 달력(MonthlyCalendar)과 같은 판(CalendarGrid)에 칸마다
 * 완료 수 대신 그날 쓴 Claude Code 신규 토큰 수를 짧게(2.8M) 적는다.
 *
 * 칸 배경은 그날 쓴 양만큼 진해진다 — 흰 카드 위에 primary 를 단계별 불투명도로 얹어
 * 흰색 → solid primary 로 이어지는 단색 순차 램프다. 단계는 전체 기록의 범위를 로그 눈금으로 나눈
 * 것(tokenScale)이라 달을 넘겨도 같은 양은 같은 색이다. 글자는 모든 단계에서 잉크(foreground)다 —
 * solid primary 위에서도 흰 글씨(3.5:1)보다 잉크(4.4:1)가 더 잘 읽힌다. 아래 범례가 단계의 뜻을 밝힌다.
 * 기록이 없거나 0 인 날은 카드 없이 옅은 날짜만 두고, 기록이 없는 날은 누를 수 없다.
 *
 * 날짜를 누르면 상세 서랍이 열린다: 그날 신규 토큰·캐시 읽기·API 환산 비용·Max 주간 한도 몫,
 * 그 아래 모델별 내역. 주간 한도 몫은 기록을 켠 날(2026-10-29)부터만 있어 없는 날은 그 줄을 뺀다.
 */
type Props = {
  /** YYYY-MM */
  month: string;
  /** 기록이 있는 날만 담긴다. */
  days: TokenDay[];
  /** 전체 기록으로 만든 색 눈금. 기록이 없으면 null. */
  scale: TokenScale | null;
  /** 오늘 날짜(YYYY-MM-DD) */
  today: string;
};

const fullNumber = (n: number) => n.toLocaleString("ko-KR");

export function TokenCalendar({ month, days, scale, today }: Props) {
  const [openDate, setOpenDate] = useState<string | null>(null);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const open = openDate ? byDate.get(openDate) : undefined;

  return (
    <div className="flex flex-col gap-sm">
      <CalendarGrid
        month={month}
        today={today}
        selected={openDate}
        onSelect={setOpenDate}
        isDisabled={(date) => !byDate.has(date)}
        cellLabel={({ date, day }) => {
          const d = byDate.get(date);
          return d ? `${day}일, ${fullNumber(d.newTokens)} 토큰` : `${day}일`;
        }}
        cellClassName={({ date, isToday }) =>
          cn(Boolean(byDate.get(date)?.newTokens) && "bg-surface", isToday && "outline outline-primary")
        }
        renderCell={({ date, day }) => {
          const tokens = byDate.get(date)?.newTokens ?? 0;
          const level = tokenLevel(tokens, scale);
          return (
            <>
              {/*
                단계 불투명도는 데이터라 인라인 스타일이다 — 할 일 달력의 사진 회전과 같은 이유로,
                새 유틸 클래스(bg-primary/40 등)는 열어 둔 브라우저의 낡은 스타일시트에 없을 수 있다.
              */}
              {level > 0 && (
                <div className="absolute inset-0 bg-primary" style={{ opacity: levelOpacity(level) }} />
              )}
              <span
                className={cn(
                  "absolute top-xs left-xs text-label-light",
                  tokens > 0 ? "text-foreground" : "text-label-400",
                )}
              >
                {day}
              </span>
              <span className={cn("relative text-label-bold text-foreground", tokens === 0 && "invisible")}>
                {compactTokens(tokens)}
              </span>
            </>
          );
        }}
      />

      {scale && (
        <div className="flex items-center justify-end gap-xs text-label text-muted">
          <span>{compactTokens(scale.min)}</span>
          {Array.from({ length: TOKEN_LEVELS }, (_, i) => (
            <span
              key={i}
              title={`${compactTokens(scale.floors[i])} 이상`}
              className="relative size-4 overflow-hidden rounded-sm bg-surface"
            >
              <span className="absolute inset-0 bg-primary" style={{ opacity: levelOpacity(i + 1) }} />
            </span>
          ))}
          <span>{compactTokens(scale.max)}</span>
        </div>
      )}

      {openDate && open && (
        <SideDrawer title={openDate} label={`${openDate} 토큰 사용량`} onClose={() => setOpenDate(null)}>
            <section className="flex flex-col gap-xs">
              <p className="text-label text-muted">신규 토큰</p>
              <p className="text-h2 text-foreground">{fullNumber(open.newTokens)}</p>
              <p className="text-body-md text-muted">
                캐시 읽기 {fullNumber(open.cacheRead)} · API 환산 {formatUsd(open.usd)}
              </p>
              {open.weekly && (
                <p className="text-body-md text-muted">Max 주간 한도의 {formatWeekly(open.weekly)}</p>
              )}
            </section>

            <section className="flex flex-col gap-sm">
              <h2 className="text-body-lg-bold text-foreground">모델별</h2>

              {open.models.length > 0 ? (
                <div className="flex flex-col gap-sm">
                  {open.models.map((m) => (
                    <Card key={m.model} className="flex items-start justify-between gap-sm">
                      <div className="flex flex-col">
                        <p className="text-body-md-bold text-foreground">{modelLabel(m.model)}</p>
                        <p className="text-label text-muted">
                          {fullNumber(m.newTokens)} 토큰 · 캐시 읽기 {compactTokens(m.cacheRead)}
                        </p>
                      </div>
                      <p className="text-body-md-bold text-foreground">{formatUsd(m.usd)}</p>
                    </Card>
                  ))}
                </div>
              ) : (
                <p className="text-body-md text-muted">이날은 Claude Code 를 쓰지 않았어요.</p>
              )}
            </section>
        </SideDrawer>
      )}
    </div>
  );
}
