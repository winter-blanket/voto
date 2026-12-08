import { execFile } from "node:child_process";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import exifr from "exifr";
import { photoFileName, type Photo, type PhotoMeta } from "./photos.ts";
import { photosDir } from "./photos-store.ts";

/*
 * 업로드된 사진을 저장 가능한 형태로 바꾼다 — 서버 전용.
 * 변환은 macOS 내장 sips 를 쓴다(아이폰 HEIC 를 의존성 없이 처리하려고).
 * EXIF 는 변환 전 원본 버퍼에서 읽는다 — sips 가 무엇을 보존하든 영향받지 않게.
 */
const run = promisify(execFile);

/** 긴 변이 이 값을 넘으면 줄인다. 넘지 않으면 건드리지 않는다(작은 사진을 늘리지 않으려고). */
const MAX_EDGE = 2000;

const USER_AGENT = "voto-web/0.1 (personal journal)";

/** `강원특별자치도` → `강원`. 화면이 좁아 시·도 이름은 짧게 쓴다. */
const PROVINCE_SUFFIX = /(특별자치도|특별자치시|특별시|광역시|도)$/;

/** Nominatim address 에서 시·도 / 시·군·구 / 읍·면·동 자리에 올 수 있는 키들. */
const PLACE_KEYS = [
  ["state", "province"],
  ["city", "county", "borough"],
  ["town", "village", "suburb", "quarter", "neighbourhood"],
] as const;

export function formatPlace(address: Record<string, unknown>): string | null {
  const parts = PLACE_KEYS.map((keys) => {
    const key = keys.find((k) => typeof address[k] === "string" && address[k]);
    return key ? String(address[key]) : null;
  });

  const [province, ...rest] = parts;
  const label = [province?.replace(PROVINCE_SUFFIX, "") ?? null, ...rest].filter(Boolean).join(" ");

  return label || null;
}

/*
 * Nominatim 은 초당 1건으로 제한한다. 여러 장을 한 번에 올려도 넘지 않도록
 * 모듈 안에서 마지막 호출 시각을 들고 간격을 맞춘다.
 *
 * 대기 시간을 계산하고 lastLookupAt 을 쓰는 두 동작이 떨어져 있으면, 겹쳐 들어온
 * 두 호출이 같은 lastLookupAt 을 읽고 둘 다 "지금 쏴도 된다"고 판단하는 경쟁이 생긴다.
 * 그래서 각 호출을 체인 하나에 이어 붙여, 앞선 호출이 시각을 확정한 뒤에야
 * 다음 호출이 대기 시간을 계산하도록 직렬화한다.
 */
let lastLookupAt = 0;
let throttleQueue: Promise<void> = Promise.resolve();

function throttle(): Promise<void> {
  const turn = throttleQueue.then(async () => {
    const wait = 1000 - (Date.now() - lastLookupAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastLookupAt = Date.now();
  });
  // 이번 차례가 실패해도 체인은 끊기지 않아야 다음 호출이 계속 이어진다.
  throttleQueue = turn.catch(() => {});
  return turn;
}

/** 좌표를 지명으로. 실패하면 null — 사진 저장은 지명 조회보다 중요하다. */
export async function lookupPlace(lat: number, lon: number): Promise<string | null> {
  await throttle();

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&accept-language=ko`;
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (!response.ok) return null;

    const body = (await response.json()) as { address?: Record<string, unknown> };
    return body.address ? formatPlace(body.address) : null;
  } catch {
    return null;
  }
}

export async function extractMeta(bytes: Buffer): Promise<Pick<PhotoMeta, "takenAt" | "gps">> {
  try {
    const parsed = await exifr.parse(bytes, { gps: true });
    const taken = parsed?.DateTimeOriginal instanceof Date ? parsed.DateTimeOriginal : null;
    const hasGps = typeof parsed?.latitude === "number" && typeof parsed?.longitude === "number";

    return {
      takenAt: taken ? taken.toISOString() : null,
      gps: hasGps ? { lat: parsed.latitude, lon: parsed.longitude } : null,
    };
  } catch {
    return { takenAt: null, gps: null };
  }
}

/** sips 로 긴 변 픽셀 수를 읽는다. 못 읽으면 0 — 그러면 리사이즈를 건너뛴다. */
async function longestEdge(path: string): Promise<number> {
  try {
    const { stdout } = await run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", path]);
    const sizes = [...stdout.matchAll(/pixel(?:Width|Height):\s*(\d+)/g)].map((m) => Number(m[1]));
    return Math.max(0, ...sizes);
  } catch {
    return 0;
  }
}

async function convertToJpeg(src: string, dest: string): Promise<void> {
  const edge = await longestEdge(src);
  const resize = edge > MAX_EDGE ? ["-Z", String(MAX_EDGE)] : [];
  await run("sips", ["-s", "format", "jpeg", ...resize, src, "--out", dest]);
}

function metaPath(month: string, file: string, dir: string): string {
  return resolve(dir, month, file.replace(/\.jpg$/, ".json"));
}

export async function writeMeta(month: string, file: string, meta: PhotoMeta, dir: string = photosDir()): Promise<void> {
  await writeFile(metaPath(month, file, dir), `${JSON.stringify(meta, null, 2)}\n`, "utf8");
}

export async function readMeta(month: string, file: string, dir: string = photosDir()): Promise<PhotoMeta | null> {
  try {
    return JSON.parse(await readFile(metaPath(month, file, dir), "utf8")) as PhotoMeta;
  } catch {
    return null;
  }
}

/**
 * 같은 초에 여러 장을 올리면 이름이 겹친다. 비어 있는 초를 찾을 때까지 1초씩 민다.
 * 존재 확인은 stat 으로만 한다 — 내용을 읽을 필요가 없다. 파일이 없다는 뜻인
 * ENOENT 만 "비어 있다"로 본다. 권한 오류 등 다른 실패를 "비어 있다"로 오인하면
 * 실제로 존재하는 파일을 덮어쓸 수 있으니 그대로 올려보낸다.
 *
 * 호출은 순차라고 가정한다 — 지금 이 앱은 importPhoto 를 한 번에 하나씩만 부른다
 * (Task 3 의 업로드도 순차 루프). 동시에 여러 importPhoto 가 겹치면 이 함수가
 * 같은 이름을 두 번 돌려줄 수 있다; 동시 업로드를 들일 때는 여기부터 다시 봐야 한다.
 */
async function freeName(monthDir: string, date: string, at: Date): Promise<string> {
  const cursor = new Date(at);

  for (let i = 0; i < 60; i += 1) {
    const name = photoFileName(date, cursor);
    try {
      await stat(resolve(monthDir, name));
      cursor.setSeconds(cursor.getSeconds() + 1);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return name;
      throw error;
    }
  }

  throw new Error("사진 파일 이름을 정하지 못했습니다.");
}

/**
 * 업로드된 바이트 한 장을 변환·저장하고 사이드카까지 쓴다.
 * HEIC·JPEG·PNG 가 모두 같은 경로를 탄다 — sips 가 포맷을 알아서 처리한다.
 */
export async function importPhoto({
  date,
  bytes,
  uploadedAt = new Date(),
  dir = photosDir(),
}: {
  date: string;
  bytes: Buffer;
  uploadedAt?: Date;
  /** 사진 루트. 테스트에서 임시 폴더를 넣으려고 열어 둔다 — readMonthlyPhotos(month, dir?) 와 같은 패턴. */
  dir?: string;
}): Promise<Photo> {
  const month = date.slice(0, 7);
  const monthDir = resolve(dir, month);
  await mkdir(monthDir, { recursive: true });

  const file = await freeName(monthDir, date, uploadedAt);
  const temp = join(tmpdir(), `voto-upload-${process.pid}-${file}`);
  const dest = resolve(monthDir, file);

  try {
    await writeFile(temp, bytes);
    const { takenAt, gps } = await extractMeta(bytes);
    await convertToJpeg(temp, dest);

    const place = gps ? await lookupPlace(gps.lat, gps.lon) : null;
    const meta: PhotoMeta = {
      takenAt,
      gps,
      place,
      placeStatus: !gps ? "none" : place ? "ok" : "failed",
      uploadedAt: uploadedAt.toISOString(),
    };

    await writeMeta(month, file, meta, dir);

    return { ...meta, month, date, file, url: `/api/photos/${month}/${file}` };
  } catch (error) {
    // 변환 뒤 무엇이 실패하든 목적지 jpg 를 지운다 — 사이드카 없는 반쪽짜리 사진이
    // 남으면 이름이 이미 쓰인 걸로 잡혀 재시도해도 되살아나지 않는다. 실패는 깨끗하게.
    await rm(dest, { force: true });
    throw error;
  } finally {
    await rm(temp, { force: true });
  }
}
