import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isPhotoFile, sortPhotos, uploadedAtFromName, type Photo, type PhotoMeta } from "./photos.ts";
import { vaultPaths } from "./voto-config.ts";

/*
 * 사진 폴더를 읽는 쪽. 서버 전용이라 클라이언트 컴포넌트에서 import 하지 않는다.
 */

/** 사진 루트 — 설정 파일의 기록 폴더(vault) 아래 `photos/`. 부를 때마다 설정을 따른다. */
export const photosDir = (): string => vaultPaths().photosDir;

const DEFAULT_META = (file: string): PhotoMeta => ({
  takenAt: null,
  gps: null,
  place: null,
  placeStatus: "none",
  uploadedAt: uploadedAtFromName(file),
});

/** 사이드카를 읽는다. 없거나 깨졌으면 기본값으로 둔다 — 사진 자체는 보여줘야 한다. */
async function readMeta(dir: string, file: string): Promise<PhotoMeta> {
  try {
    const raw = await readFile(resolve(dir, file.replace(/\.jpg$/, ".json")), "utf8");
    return { ...DEFAULT_META(file), ...(JSON.parse(raw) as Partial<PhotoMeta>) };
  } catch {
    return DEFAULT_META(file);
  }
}

/**
 * 한 달치 사진을 날짜별로 묶어 돌려준다. 각 날짜의 사진은 정렬된 상태다.
 * 폴더가 없으면 빈 Map.
 *
 * @param month `YYYY-MM`
 * @param dir 사진 루트. 테스트에서 임시 폴더를 넣으려고 열어 둔다.
 */
export async function readMonthlyPhotos(
  month: string,
  dir: string = photosDir(),
): Promise<Map<string, Photo[]>> {
  const monthDir = resolve(dir, month);

  let files: string[];
  try {
    files = await readdir(monthDir);
  } catch {
    return new Map();
  }

  const photos = await Promise.all(
    files.filter(isPhotoFile).map(async (file) => ({
      ...(await readMeta(monthDir, file)),
      month,
      date: file.slice(0, 10),
      file,
      url: `/api/photos/${month}/${file}`,
    })),
  );

  const byDate = new Map<string, Photo[]>();
  for (const photo of photos) {
    byDate.set(photo.date, [...(byDate.get(photo.date) ?? []), photo]);
  }
  for (const [date, list] of byDate) byDate.set(date, sortPhotos(list));

  return byDate;
}
