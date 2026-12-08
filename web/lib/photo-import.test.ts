import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { formatPlace, extractMeta, importPhoto, lookupPlace } from "./photo-import.ts";
import { photoFileName, formatTakenAt } from "./photos.ts";

/*
 * 이 파일의 모든 테스트는 네트워크 없이 돌아야 한다. fetch 를 통째로 "호출되면
 * 곧장 실패하는" 함수로 막아 두고, 실제 Nominatim 을 흉내내야 하는 테스트만
 * 자기 안에서 로컬로 바꿔치기했다가 이 막힌 함수로 되돌린다 — 되돌리는 대상이
 * 실제 fetch 가 아니라 이 막힌 함수이므로, 어느 테스트가 모킹을 빼먹으면 조용히
 * 실네트워크로 새지 않고 바로 실패해서 드러난다.
 */
before(() => {
  globalThis.fetch = (async () => {
    throw new Error("테스트에서 fetch 가 모킹되지 않은 채 호출됐다 — 네트워크 접근 금지.");
  }) as unknown as typeof fetch;
});

test("formatPlace 는 시·도, 시·군·구, 읍·면·동을 이어 붙인다", () => {
  assert.equal(
    formatPlace({ state: "강원특별자치도", city: "강릉시", town: "주문진읍" }),
    "강원 강릉시 주문진읍",
  );
});

test("formatPlace 는 도 접미사를 떼어 짧게 만든다", () => {
  assert.equal(formatPlace({ state: "서울특별시", borough: "마포구", quarter: "연남동" }), "서울 마포구 연남동");
  assert.equal(formatPlace({ state: "경기도", city: "성남시", suburb: "분당구" }), "경기 성남시 분당구");
});

test("formatPlace 는 빈 자리를 건너뛴다", () => {
  assert.equal(formatPlace({ state: "제주특별자치도", city: "서귀포시" }), "제주 서귀포시");
});

test("formatPlace 는 쓸 값이 하나도 없으면 null", () => {
  assert.equal(formatPlace({ country: "대한민국" }), null);
});

// __fixtures__/iphone.heic 는 실제 사진이 아니라 합성 그라데이션 이미지에 아이폰 꼴 EXIF
// (DateTimeOriginal 2021:10:14 08:45:31 +09:00, 좌표는 서울시청 부근 가짜 값)를 넣어 sips 로 HEIC 로 바꾼 것이다.
test("extractMeta 는 아이폰 HEIC 에서 촬영 시각과 좌표를 읽는다", async () => {
  const bytes = await readFile(join(import.meta.dirname, "__fixtures__", "iphone.heic"));
  const meta = await extractMeta(bytes);

  assert.ok(meta.takenAt, "촬영 시각이 있어야 한다");
  assert.ok(meta.gps, "좌표가 있어야 한다");
  assert.ok(Math.abs(meta.gps!.lat) <= 90 && Math.abs(meta.gps!.lon) <= 180);
});

// 이 두 단언은 EXIF 추출 → 화면 표시로 이어지는 경로 전체를 값으로 고정한다.
// 픽스처의 원본 EXIF 시각은 `2021:10:14 08:45:31 +09:00` 이고, exifr 는 오프셋을
// 무시한 채 서버 머신 시간대로 읽는다(설계된 동작). 이 자리가 없으면 extractMeta
// 나 formatTakenAt 어느 한쪽이 바뀌어도 화면에 찍히는 시각이 조용히 밀릴 수 있다.
test("extractMeta 는 아이폰 HEIC 의 촬영 시각을 정확한 ISO 값으로 읽는다", async () => {
  const bytes = await readFile(join(import.meta.dirname, "__fixtures__", "iphone.heic"));
  const meta = await extractMeta(bytes);

  assert.equal(meta.takenAt, "2021-10-13T23:45:31.000Z");
});

test("formatTakenAt 은 그 값을 카메라가 찍은 그대로의 벽시계 시각으로 보여준다", () => {
  assert.equal(formatTakenAt("2021-10-13T23:45:31.000Z"), "AM 08:45");
});

test("extractMeta 는 EXIF 가 없는 파일에서 null 을 돌려준다", async () => {
  // 1x1 PNG — EXIF 가 없다.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const meta = await extractMeta(png);

  assert.equal(meta.takenAt, null);
  assert.equal(meta.gps, null);
});

test("lookupPlace 는 이미 최근 호출이 있는 상태에서 겹쳐 들어와도 최소 1초 간격을 지킨다", async () => {
  // Nominatim 을 실제로 때리지 않고 fetch 를 흉내내, throttle 의 직렬화만 잰다.
  const calls: number[] = [];
  const blockedFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    calls.push(Date.now());
    return {
      ok: true,
      json: async () => ({ address: { state: "서울특별시", city: "마포구" } }),
    };
  }) as unknown as typeof fetch;

  try {
    // 워밍업: lastLookupAt 을 "방금"으로 만든다. 이 호출 자체는 재는 대상이 아니다.
    await lookupPlace(37.5, 127.0);
    calls.length = 0;

    // 이제 두 호출을 동시에 쏜다 — 둘 다 막 갱신된 lastLookupAt 을 보고
    // 양의 대기 시간을 계산해야 하는 상황을 실제로 만든다. 이 상태를 만들지
    // 않으면(예: 워밍업 없이 lastLookupAt=0 에서 바로 두 호출을 쏘면) 첫 호출이
    // 대기 없이 동기적으로 끝나 버려 두 번째 호출이 항상 "방금 갱신된" 값만
    // 보게 되고, 경쟁 상황 자체가 만들어지지 않는다.
    await Promise.all([lookupPlace(37.5, 127.0), lookupPlace(37.5, 127.0)]);
  } finally {
    globalThis.fetch = blockedFetch;
  }

  assert.equal(calls.length, 2);
  assert.ok(calls[1] - calls[0] >= 900, `두 호출 간격이 900ms 이상이어야 한다 (실제 ${calls[1] - calls[0]}ms)`);
});

test("importPhoto 는 stat 오류가 ENOENT 가 아니면 이름을 그냥 넘겨받지 않는다", async () => {
  // freeName 이 고를 첫 이름 자리에 자기참조 심볼릭 링크를 두면 stat 이 ENOENT 가
  // 아닌 ELOOP 로 실패한다 — 예전 코드(모든 오류를 "비어 있다"로 봄)라면 이 이름을
  // 그대로 돌려줬을 것이다.
  // 사진 루트는 실제 기록 폴더의 photos/ 가 아니라 임시 폴더로 준다 — 테스트가
  // 사용자가 실제로 열어보는 사진 폴더에 흔적을 남기면 안 된다.
  const dir = await mkdtemp(join(tmpdir(), "voto-photo-import-"));
  const month = "1999-02";
  const date = "1999-02-01";
  const monthDir = resolve(dir, month);
  const uploadedAt = new Date("1999-02-01T00:00:00");
  const file = photoFileName(date, uploadedAt);
  const target = resolve(monthDir, file);

  await mkdir(monthDir, { recursive: true });
  await symlink(target, target);

  const bytes = await readFile(join(import.meta.dirname, "__fixtures__", "iphone.heic"));

  try {
    await assert.rejects(() => importPhoto({ date, bytes, uploadedAt, dir }));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("importPhoto 는 변환 뒤 실패하면 목적지 jpg 를 지운다", async () => {
  // writeMeta 가 쓸 자리에 미리 디렉터리를 놔서 사이드카 쓰기가 실패하게 만든다.
  // 여기도 임시 폴더를 쓴다 — 실제 사진 폴더에는 흔적을 남기지 않는다.
  const dir = await mkdtemp(join(tmpdir(), "voto-photo-import-"));
  const month = "1999-01";
  const date = "1999-01-01";
  const monthDir = resolve(dir, month);
  const uploadedAt = new Date("1999-01-01T00:00:00");
  const file = photoFileName(date, uploadedAt);
  const dest = resolve(monthDir, file);
  const sidecarAsDir = resolve(monthDir, file.replace(/\.jpg$/, ".json"));

  await mkdir(sidecarAsDir, { recursive: true });

  const bytes = await readFile(join(import.meta.dirname, "__fixtures__", "iphone.heic"));

  // 이 픽스처는 GPS 가 있어 importPhoto 가 lookupPlace(Nominatim) 까지 부른다.
  // 이 테스트가 보려는 건 사이드카 쓰기 실패뿐이니 fetch 는 로컬로 흉내낸다.
  const blockedFetch = globalThis.fetch;
  globalThis.fetch = (async () => ({
    ok: true,
    json: async () => ({ address: { state: "서울특별시", city: "마포구" } }),
  })) as unknown as typeof fetch;

  try {
    await assert.rejects(() => importPhoto({ date, bytes, uploadedAt, dir }));
    // 실패 후에는 목적지 jpg 가 남아 있으면 안 된다.
    await assert.rejects(() => readFile(dest));
  } finally {
    globalThis.fetch = blockedFetch;
    await rm(dir, { recursive: true, force: true });
  }
});
