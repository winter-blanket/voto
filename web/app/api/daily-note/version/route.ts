import { NextResponse } from "next/server";
import { dailyNoteVersion, logicalToday } from "@/lib/daily-note";
import { todoFileVersion } from "@/lib/todo-file";

/*
 * 화면이 읽는 마크다운(오늘 데일리 노트, para/todo.md)이 마지막으로 바뀐 시각을 알려준다.
 * 화면(DailyNoteWatcher)이 이 값을 주기적으로 물어보다가 값이 달라지면 스스로 새로고침한다.
 * 두 파일 다 웹 밖(설정의 기록 폴더)에 있어서 Next 의 HMR 이 감시하지 않는다 — 그래서 이 경로가 필요하다.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const [{ date, mtime }, todo] = await Promise.all([
    dailyNoteVersion(logicalToday()),
    todoFileVersion(),
  ]);

  return NextResponse.json({ date, mtime, todo }, { headers: { "Cache-Control": "no-store" } });
}
