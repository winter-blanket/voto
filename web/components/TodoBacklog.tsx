"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { Card } from "@/components/Card";
import { TodoBody } from "@/components/TodoCard";
import { cn } from "@/lib/cn";
import type { OwnerGroup } from "@/lib/todo-file";

/*
 * `para/todo.md` 의 전체 할 일 — 데스크톱 화면의 오른쪽 칸.
 *
 * 소속(개인·회사·미분류 등)은 탭으로 가른다. 한 번에 한 소속만 보여 목록이 짧아지고,
 * 다른 소속으로 넘어갈 때 스크롤을 내리지 않아도 된다. 첫 탭은 목록의 첫 소속이다
 * (순서는 lib/todo-file.ts 가 정한다 — 설정의 workspaces 순서 → 나머지 가나다순).
 *
 * 왼쪽 칸(오늘 할 일)보다 항목이 훨씬 많아서, 할 일 하나당 카드 하나로 두면 카드 수십 개가 늘어선다.
 * 그래서 프로젝트 하나를 카드 하나로 묶고 안에서는 1px 선으로만 나눈다 — `진행중` 묶음과 같은 모양이다.
 * 할 일 타이포(body-lg-medium)는 왼쪽 칸과 같게 둬서 두 칸이 같은 목록처럼 읽히게 한다.
 *
 * 프로젝트 이름이 빈 묶음(`# 미분류` 처럼 프로젝트 없이 적힌 할 일)은 제목 없이 카드만 그린다.
 * 할 일이 없는 진행 중 프로젝트는 반대로 카드 없이 제목만 그린다.
 */
export function TodoBacklog({ owners }: { owners: OwnerGroup[] }) {
  // 탭이 바뀌어도(파일이 고쳐져 소속이 줄어도) 범위를 벗어나지 않게 인덱스를 되감는다.
  const [selected, setSelected] = useState(0);
  const current = owners[selected] ?? owners[0];

  if (!current) {
    return <p className="text-body-md text-muted">todo.md 에 할 일이 없어요.</p>;
  }

  return (
    <div className="flex flex-col gap-md">
      <div role="tablist" aria-label="소속" className="flex border-b border-label-500">
        {owners.map((group, i) => {
          const active = group === current;

          return (
            <button
              key={group.owner}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelected(i)}
              className={cn(
                // 아래 선은 탭 줄 전체에 깔린 1px 위에 덧그린다 — 고른 탭만 선이 굵고 진해진다.
                "-mb-px border-b-2 px-md py-sm",
                active
                  ? "border-primary text-body-md-bold text-foreground"
                  : "border-transparent text-body-md text-muted",
              )}
            >
              {group.owner}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="flex flex-col gap-md">
        {current.projects.map((project) => (
          <section key={project.project} className="flex flex-col gap-sm">
            {project.project && (
              <h3 className="flex items-center gap-xs text-body-md-light text-foreground">
                {/* 맨 위로 올라온 이유를 제목 옆에서 바로 알 수 있게 Favorite 에만 별을 붙인다. */}
                {project.favorite && (
                  <Star size={14} aria-label="Favorite" className="shrink-0 fill-primary text-primary" />
                )}
                {project.project}
              </h3>
            )}
            {/* 할 일이 없는 진행 중 프로젝트는 제목만 남긴다 — 빈 카드를 그리지 않는다. */}
            {project.todos.length > 0 && (
              <Card className="flex flex-col gap-sm">
                {project.todos.map((todo, i) => (
                  <div key={i} className={cn(i > 0 && "border-t border-label-500 pt-sm")}>
                    <TodoBody todo={todo} />
                  </div>
                ))}
              </Card>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
