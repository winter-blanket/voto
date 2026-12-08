import { redirect } from "next/navigation";

/*
 * 월간 기록은 홈 화면에 합쳐졌다. 예전 주소로 들어와도 깨지지 않게 보던 달만 들고 넘긴다.
 */
export const dynamic = "force-dynamic";

export default async function Monthly({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month } = await searchParams;
  redirect(/^\d{4}-\d{2}$/.test(month ?? "") ? `/?month=${month}` : "/");
}
