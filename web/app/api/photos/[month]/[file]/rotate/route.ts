import { NextResponse } from "next/server";
import { readMeta, writeMeta } from "@/lib/photo-import";
import { isMonthSegment, isPhotoFile, nextRotation } from "@/lib/photos";

/*
 * 사진을 90도씩 돌린다. JPEG 은 건드리지 않고 각도만 사이드카에 적는다 —
 * 다시 굽지 않아 화질이 깎이지 않고, 되돌리기도 각도를 되돌리면 끝이다.
 * 화면은 이 값을 CSS 회전으로 얹어 그린다.
 */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ month: string; file: string }> };

export async function POST(request: Request, { params }: Params) {
  const { month, file } = await params;
  if (!isMonthSegment(month) || !isPhotoFile(file)) {
    return NextResponse.json({ error: "잘못된 경로입니다." }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as { delta?: unknown } | null;
  if (body?.delta !== 90 && body?.delta !== -90) {
    return NextResponse.json({ error: "회전 각도가 잘못됐습니다." }, { status: 400 });
  }

  try {
    const meta = await readMeta(month, file);
    if (!meta) return NextResponse.json({ error: "사진을 찾을 수 없습니다." }, { status: 404 });

    const rotate = nextRotation(meta.rotate, body.delta);
    await writeMeta(month, file, { ...meta, rotate });

    return NextResponse.json({ rotate });
  } catch {
    return NextResponse.json({ error: "사진을 돌리지 못했습니다." }, { status: 500 });
  }
}
