import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { BANNER_TAG, parseBanner, type SiteBanner } from "./banner";

// Banner đang bật, đọc trên server và cache (một mục cho cả site, gắn tag "site-banner"): mỗi lượt mở trang không gọi API.
// Admin lưu banner thì revalidateSiteBanner() làm mới tag ở instance đang phục vụ; instance còn lại (blue-green) tự làm mới
// sau tối đa 5 phút. API chậm, lỗi, hay lúc build (máy CI không thấy API): không banner, tuổi thọ ngắn để tự sửa.
export async function getSiteBanner(): Promise<SiteBanner | null> {
  "use cache";
  cacheTag(BANNER_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  return fetchSiteBanner();
}

export async function fetchSiteBanner(doFetch: typeof fetch = fetch): Promise<SiteBanner | null> {
  try {
    const response = await doFetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/banner`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(1_500) });
    if (response.status !== 200) return null;
    return parseBanner(await response.json());
  } catch {
    return null;
  }
}
