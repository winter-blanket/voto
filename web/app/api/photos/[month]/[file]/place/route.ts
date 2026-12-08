import { NextResponse } from "next/server";
import { lookupPlace, readMeta, writeMeta } from "@/lib/photo-import";
import { isMonthSegment, isPhotoFile } from "@/lib/photos";

/*
 * 업로드 때 지명 조회에 실패한 사진을 나중에 메꾼다.
 * 상세 시트가 placeStatus === "failed" 인 사진을 열 때 한 번 부른다.
 */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ month: string; file: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { month, file } = await params;
  if (!isMonthSegment(month) || !isPhotoFile(file)) {
    return NextResponse.json({ error: "잘못된 경로입니다." }, { status: 400 });
  }

  try {
    const meta = await readMeta(month, file);
    if (!meta) return NextResponse.json({ error: "사진을 찾을 수 없습니다." }, { status: 404 });
    if (!meta.gps) return NextResponse.json({ place: null, placeStatus: "none" });

    const place = await lookupPlace(meta.gps.lat, meta.gps.lon);
    const placeStatus = place ? "ok" : "failed";
    await writeMeta(month, file, { ...meta, place, placeStatus });

    return NextResponse.json({ place, placeStatus });
  } catch {
    return NextResponse.json({ error: "지명을 다시 조회하지 못했습니다." }, { status: 500 });
  }
}
