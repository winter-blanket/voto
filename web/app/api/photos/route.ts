import { NextResponse } from "next/server";
import { importPhoto } from "@/lib/photo-import";
import type { Photo } from "@/lib/photos";

/*
 * 사진 업로드. 여러 장을 한 번에 받는다.
 * 사진마다 순차로 처리한다 — Nominatim 초당 1건 제한을 photo-import 안에서 지키기 때문에
 * 병렬로 돌려도 어차피 줄을 선다.
 */
export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 카메라 롤에서 한 번에 여러 장을 골라도 서버가 감당할 수 있는 개수 상한. */
const MAX_FILES = 20;
/**
 * 한 요청의 전체 바이트 상한(100MB). formData 파싱 단계를 막아주지는 못한다 —
 * 이 시점엔 이미 Next 의 멀티파트 파서가 각 파일을 다 읽어들인 뒤다.
 * 이 검사가 실제로 막는 건 그 다음 단계, 즉 파일마다 반복되는 arrayBuffer() 복사·
 * sips 변환·디스크 쓰기다.
 */
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    // 중간에 끊기거나 형식이 깨진 멀티파트 요청은 파싱 단계에서 던진다 — Next 의
    // 기본 에러 응답으로 새 나가지 않게 여기서 잡아 깔끔한 400 으로 바꾼다.
    return NextResponse.json({ error: "요청을 읽지 못했습니다." }, { status: 400 });
  }
  const date = String(form.get("date") ?? "");

  if (!DATE.test(date)) {
    return NextResponse.json({ error: "날짜 형식이 올바르지 않습니다." }, { status: 400 });
  }

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "올릴 사진이 없습니다." }, { status: 400 });
  }
  if (files.length > MAX_FILES) {
    return NextResponse.json({ error: `한 번에 최대 ${MAX_FILES}장까지만 올릴 수 있습니다.` }, { status: 400 });
  }
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    return NextResponse.json({ error: "올린 사진의 전체 용량이 너무 큽니다." }, { status: 400 });
  }

  const photos: Photo[] = [];
  const failed: { name: string; message: string }[] = [];

  for (const file of files) {
    try {
      photos.push(await importPhoto({ date, bytes: Buffer.from(await file.arrayBuffer()) }));
    } catch {
      // 실패 원인(파일시스템 경로·스택)은 클라이언트로 내보내지 않는다 — 실패했다는 사실만 짧게 알린다.
      failed.push({ name: file.name, message: "사진을 가져오지 못했습니다." });
    }
  }

  // 한 장도 못 건졌으면 200 이 아니다 — 요청 자체는 멀쩡했지만(그래서 400 은 아니다)
  // 내용물(사진)을 하나도 처리하지 못했다는 뜻이라 422 로 구분한다. 1장이라도 성공하면
  // 부분 성공으로 보고 그대로 200 을 유지한다.
  const status = photos.length === 0 && failed.length > 0 ? 422 : 200;
  return NextResponse.json({ photos, failed }, { status });
}
