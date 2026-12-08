import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  photoFileName,
  isPhotoFile,
  isMonthSegment,
  sortPhotos,
  formatTakenAt,
  placeLabel,
  photoRotation,
  nextRotation,
  type Photo,
} from "./photos.ts";
import { readMonthlyPhotos } from "./photos-store.ts";

function photo(file: string, over: Partial<Photo> = {}): Photo {
  return {
    month: "2026-08",
    date: "2026-08-31",
    file,
    url: `/api/photos/2026-08/${file}`,
    takenAt: null,
    gps: null,
    place: null,
    placeStatus: "none",
    uploadedAt: "2026-08-31T05:30:22.000Z",
    ...over,
  };
}

test("photoFileName 은 날짜와 업로드 시각을 담는다", () => {
  // 2026-08-31 14:30:22 KST
  const at = new Date("2026-08-31T05:30:22.000Z");
  assert.equal(photoFileName("2026-08-31", at), "2026-08-31-143022.jpg");
});

test("photoFileName 은 한 자리 시각을 0 으로 채운다", () => {
  const at = new Date("2026-08-30T15:04:05.000Z"); // 2026-08-31 00:04:05 KST
  assert.equal(photoFileName("2026-08-31", at), "2026-08-31-000405.jpg");
});

test("isPhotoFile 은 규격에 맞는 이름만 받는다", () => {
  assert.equal(isPhotoFile("2026-08-31-143022.jpg"), true);
  assert.equal(isPhotoFile("2026-08-31-143022.json"), false);
  assert.equal(isPhotoFile("../../etc/passwd"), false);
  assert.equal(isPhotoFile("2026-08-31.jpg"), false);
});

test("isMonthSegment 는 YYYY-MM 만 받는다", () => {
  assert.equal(isMonthSegment("2026-08"), true);
  assert.equal(isMonthSegment(".."), false);
  assert.equal(isMonthSegment("2026-8"), false);
});

test("sortPhotos 는 takenAt 우선, 없으면 uploadedAt 으로 오름차순 정렬한다", () => {
  const a = photo("a.jpg", { takenAt: "2026-08-31T03:00:00.000Z" });
  const b = photo("b.jpg", { takenAt: "2026-08-31T01:00:00.000Z" });
  const c = photo("c.jpg", { takenAt: null, uploadedAt: "2026-08-31T02:00:00.000Z" });

  assert.deepEqual(
    sortPhotos([a, b, c]).map((p) => p.file),
    ["b.jpg", "c.jpg", "a.jpg"],
  );
});

test("formatTakenAt 은 저널 표기(AM/PM 12시간제)를 따른다", () => {
  assert.equal(formatTakenAt("2026-08-31T11:45:00.000Z"), "PM 08:45"); // KST 20:45
  assert.equal(formatTakenAt("2026-08-30T22:05:00.000Z"), "AM 07:05"); // KST 07:05
  assert.equal(formatTakenAt("2026-08-31T03:00:00.000Z"), "PM 12:00"); // KST 12:00
  assert.equal(formatTakenAt("2026-08-30T15:00:00.000Z"), "AM 12:00"); // KST 00:00
});

test("formatTakenAt 은 값이 없으면 정보 없음", () => {
  assert.equal(formatTakenAt(null), "정보 없음");
});

test("placeLabel 은 지명이 없으면 정보 없음", () => {
  assert.equal(placeLabel(photo("a.jpg", { place: "강원 강릉시 주문진읍" })), "강원 강릉시 주문진읍");
  assert.equal(placeLabel(photo("a.jpg", { place: null, placeStatus: "failed" })), "정보 없음");
});

test("readMonthlyPhotos 는 날짜별로 묶고 사이드카를 읽어 붙인다", async () => {
  const root = await mkdtemp(join(tmpdir(), "voto-photos-"));
  const month = join(root, "2026-08");
  await mkdir(month);

  await writeFile(join(month, "2026-08-31-143022.jpg"), "");
  await writeFile(
    join(month, "2026-08-31-143022.json"),
    JSON.stringify({
      takenAt: "2026-08-31T03:00:00.000Z",
      gps: { lat: 37.8, lon: 128.9 },
      place: "강원 강릉시 주문진읍",
      placeStatus: "ok",
      uploadedAt: "2026-08-31T05:30:22.000Z",
    }),
  );
  await writeFile(join(month, "2026-08-30-090000.jpg"), "");

  const byDate = await readMonthlyPhotos("2026-08", root);

  assert.deepEqual([...byDate.keys()].sort(), ["2026-08-30", "2026-08-31"]);
  const [first] = byDate.get("2026-08-31")!;
  assert.equal(first.place, "강원 강릉시 주문진읍");
  assert.equal(first.url, "/api/photos/2026-08/2026-08-31-143022.jpg");
});

test("readMonthlyPhotos 는 사이드카가 없으면 기본값으로 채운다", async () => {
  const root = await mkdtemp(join(tmpdir(), "voto-photos-"));
  await mkdir(join(root, "2026-08"));
  await writeFile(join(root, "2026-08", "2026-08-30-090000.jpg"), "");

  const [only] = (await readMonthlyPhotos("2026-08", root)).get("2026-08-30")!;
  assert.equal(only.takenAt, null);
  assert.equal(only.placeStatus, "none");
  assert.equal(only.uploadedAt, "2026-08-30T00:00:00.000Z"); // 파일명에서 복원
});

test("readMonthlyPhotos 는 폴더가 없으면 빈 결과", async () => {
  const root = await mkdtemp(join(tmpdir(), "voto-photos-"));
  assert.equal((await readMonthlyPhotos("2026-08", root)).size, 0);
});

test("photoRotation 은 각도가 없거나 이상하면 0", () => {
  assert.equal(photoRotation({}), 0);
  assert.equal(photoRotation({ rotate: 90 }), 90);
  // 손으로 고친 사이드카가 엉뚱한 값을 들고 있어도 화면이 깨지지 않아야 한다.
  assert.equal(photoRotation({ rotate: 45 as never }), 0);
});

test("nextRotation 은 0·90·180·270 안에서 감긴다", () => {
  assert.equal(nextRotation(0, 90), 90);
  assert.equal(nextRotation(270, 90), 0);
  assert.equal(nextRotation(0, -90), 270);
  assert.equal(nextRotation(90, -90), 0);
  // 회전 기능 이전 사이드카에는 rotate 가 없다.
  assert.equal(nextRotation(undefined, -90), 270);
});
