import { readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { NextResponse } from "next/server";
import { isMonthSegment, isPhotoFile } from "@/lib/photos";
import { photosDir } from "@/lib/photos-store";

/*
 * 사진은 웹 루트 밖(설정의 기록 폴더 `photos/`)에 있어 정적 서빙이 안 된다. 여기서 읽어 내보낸다.
 * 파일명은 날짜 + 저장 시각(초 단위)으로 정하고, 같은 초에 겹치면 freeName() 이 초를 밀어
 * "현재 디스크에 있는 파일" 기준으로만 유일하다. 그래서 삭제 후 같은 날짜·같은 초에
 * 재업로드하면 이름이 재사용될 수 있고, 그 경우 불변 캐시를 건 브라우저가 옛 사진을
 * 계속 보여줄 수 있다 — 손으로 재현하기 사실상 불가능한 경합이라 감수하고 캐시 정책은 유지한다.
 */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ month: string; file: string }> };

/** 경로 탈출을 막는다. 규격에 맞는 이름만 파일시스템에 닿게 한다. */
async function locate(params: Params["params"]): Promise<string | null> {
  const { month, file } = await params;
  if (!isMonthSegment(month) || !isPhotoFile(file)) return null;
  return resolve(photosDir(), month, file);
}

export async function GET(_request: Request, { params }: Params) {
  const path = await locate(params);
  if (!path) return new NextResponse("잘못된 경로입니다.", { status: 400 });

  try {
    const bytes = await readFile(path);
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("사진을 찾을 수 없습니다.", { status: 404 });
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const path = await locate(params);
  if (!path) return NextResponse.json({ error: "잘못된 경로입니다." }, { status: 400 });

  try {
    // 이미 지워졌거나 애초에 없던 사진이어도 성공으로 본다(멱등 삭제) — force:true 라
    // 존재 여부와 무관하게 여기까지 오면 ok:true 를 돌려준다.
    await rm(path, { force: true });
    await rm(path.replace(/\.jpg$/, ".json"), { force: true });
  } catch {
    return NextResponse.json({ error: "사진을 지우지 못했습니다." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
