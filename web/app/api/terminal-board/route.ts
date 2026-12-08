import { NextResponse } from "next/server";
import { applyBoardAction, readBoard } from "@/lib/terminal-board-store";
import type { BoardAction } from "@/lib/terminal-layout";

/*
 * 터미널 진행 현황판. 화면(TerminalStatus)이 GET 을 2초마다 묻고, 카드를 옮기거나 window·pane 을
 * 고칠 때 POST 로 조작 하나를 보낸다. 응답은 둘 다 고친 뒤의 판이다.
 */
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  return NextResponse.json({ board: await readBoard(), now: Date.now() }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  try {
    const action = (await request.json()) as BoardAction;
    return NextResponse.json({ board: await applyBoardAction(action), now: Date.now() }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "판을 고치지 못했어요." }, { status: 400 });
  }
}
