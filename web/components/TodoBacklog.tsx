"use client";

import { Star } from "lucide-react";
import { Card } from "@/components/Card";
import { TodoBody } from "@/components/TodoCard";
import { cn } from "@/lib/cn";
import type { BacklogProject } from "@/lib/todo-file";

/*
 * `todo.md` 의 전체 할 일 — 데스크톱 화면의 오른쪽 칸.
 *
 * 왼쪽 칸(오늘 할 일)보다 항목이 훨씬 많아서, 할 일 하나당 카드 하나로 두면 카드 수십 개가 늘어선다.
 * 그래서 프로젝트 하나를 카드 하나로 묶고 안에서는 1px 선으로만 나눈다 — `진행중` 묶음과 같은 모양이다.
 * 할 일 타이포(body-lg-medium)는 왼쪽 칸과 같게 둬서 두 칸이 같은 목록처럼 읽히게 한다.
 *
 * 프로젝트 이름이 빈 묶음(프로젝트 없이 적힌 할 일)은 제목 없이 카드만 그린다.
 * 할 일이 없는 진행 중 프로젝트는 반대로 카드 없이 제목만 그린다.
 * 순서는 lib/todo-file.ts 가 정한다 — 이름 없는 묶음 → Favorite → 가나다순.
 */
export function TodoBacklog({ projects }: { projects: BacklogProject[] }) {
  if (projects.length === 0) {
    return <p className="text-body-md text-muted">todo.md 에 할 일이 없어요.</p>;
  }

  return (
    <div className="flex flex-col gap-md">
      <div className="flex flex-col gap-md">
        {projects.map((project) => (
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
