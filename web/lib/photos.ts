/*
 * 월간 기록 '사진으로 보기' 가 쓰는 사진 저장 규칙.
 * 사진은 기록 폴더의 photos/YYYY-MM/YYYY-MM-DD-HHMMSS.jpg 로 두고,
 * 같은 이름의 .json 사이드카에 촬영 시각·좌표·지명을 담는다.
 * 마크다운(할 일)과는 무관한 별도 자산이다 — 설계는 docs/superpowers/specs/2026-08-31-monthly-photo-view-design.md.
 *
 * 클라이언트 컴포넌트도 이 파일을 가져다 쓴다. node: 모듈을 여기 들이지 않는다 —
 * 파일시스템에 닿는 코드는 photos-store.ts 에 있다.
 * Next 밖(node --test)에서도 돌아야 해서 @/ 별칭도 쓰지 않는다.
 */
export type PhotoPlaceStatus = "ok" | "none" | "failed";

const ROTATIONS = [0, 90, 180, 270] as const;

export type PhotoRotation = (typeof ROTATIONS)[number];

export type PhotoMeta = {
  /** EXIF DateTimeOriginal(ISO). 없으면 null. */
  takenAt: string | null;
  /** EXIF 위경도. 없으면 null. */
  gps: { lat: number; lon: number } | null;
  /** 역지오코딩으로 얻은 지명. 아직 못 얻었으면 null. */
  place: string | null;
  placeStatus: PhotoPlaceStatus;
  /** 업로드 시각(ISO). takenAt 이 없을 때 정렬 기준이 된다. */
  uploadedAt: string;
  /**
   * 사람이 손으로 더 돌린 각도(시계 방향). 없으면 0.
   * EXIF Orientation 은 브라우저가 이미 적용하므로, 이 값은 그 위에 더 얹는 보정이다 —
   * 폰을 눕혀 찍어 Orientation 자체가 틀렸을 때 쓴다.
   */
  rotate?: PhotoRotation;
};

export type Photo = PhotoMeta & {
  /** YYYY-MM */
  month: string;
  /** YYYY-MM-DD */
  date: string;
  /** YYYY-MM-DD-HHMMSS.jpg */
  file: string;
  /** 화면이 <img src> 로 쓰는 주소. */
  url: string;
};

const PHOTO_FILE = /^(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})(\d{2})\.jpg$/;
const MONTH = /^\d{4}-\d{2}$/;

export function isPhotoFile(file: string): boolean {
  return PHOTO_FILE.test(file);
}

export function isMonthSegment(segment: string): boolean {
  return MONTH.test(segment);
}

/** `2026-08-31` + 14:30:22 → `2026-08-31-143022.jpg`. 시각은 로컬 시간대로 읽는다. */
export function photoFileName(date: string, uploadedAt: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const time = `${pad(uploadedAt.getHours())}${pad(uploadedAt.getMinutes())}${pad(uploadedAt.getSeconds())}`;
  return `${date}-${time}.jpg`;
}

/** 사이드카가 없을 때 파일명에 박힌 업로드 시각을 되살린다. */
export function uploadedAtFromName(file: string): string {
  const m = file.match(PHOTO_FILE);
  if (!m) return new Date(0).toISOString();
  const [, date, hh, mm, ss] = m;
  return new Date(`${date}T${hh}:${mm}:${ss}`).toISOString();
}

/** 정렬 기준 — 찍은 시각이 있으면 그것, 없으면 올린 시각. */
function sortKey(photo: Photo): number {
  return new Date(photo.takenAt ?? photo.uploadedAt).getTime();
}

export function sortPhotos(photos: Photo[]): Photo[] {
  return [...photos].sort((a, b) => sortKey(a) - sortKey(b));
}

/** 저널 표기와 같은 AM/PM 12시간제. 값이 없으면 정보 없음. */
export function formatTakenAt(iso: string | null): string {
  if (!iso) return "정보 없음";
  const at = new Date(iso);
  const hours = at.getHours();
  const period = hours < 12 ? "AM" : "PM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${period} ${String(hour12).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
}

export function placeLabel(meta: PhotoMeta): string {
  return meta.place ?? "정보 없음";
}

function isRotation(value: unknown): value is PhotoRotation {
  return (ROTATIONS as readonly unknown[]).includes(value);
}

/** 사이드카에 각도가 없거나(회전 기능 이전 파일) 값이 이상하면 0 으로 본다. */
export function photoRotation(meta: Pick<PhotoMeta, "rotate">): PhotoRotation {
  return isRotation(meta.rotate) ? meta.rotate : 0;
}

/** 현재 각도에 delta 를 더해 0·90·180·270 중 하나로 되돌린다. 음수도 감는다. */
export function nextRotation(current: unknown, delta: number): PhotoRotation {
  const base = isRotation(current) ? current : 0;
  const turned = (((base + delta) % 360) + 360) % 360;
  return isRotation(turned) ? turned : base;
}
