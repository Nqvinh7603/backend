import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { BANNER_TAG, parseBanner, parseBanners, type SiteBanner } from "./banner";

// Các banner đang hiện (mỗi đối tượng tối đa một), đọc trên server và cache (một mục cho cả site, gắn tag "site-banner"): mỗi
// lượt mở trang không gọi API, và bản cache giống nhau cho mọi người xem; HTML chứa mọi banner, CSS hiện cái của người xem (site-banner.tsx).
// Admin lưu banner thì revalidateSiteBanner() làm mới tag ở instance đang phục vụ; instance còn lại (blue-green) tự làm mới
// sau tối đa 5 phút. API chậm, lỗi, hay lúc build (máy CI không thấy API): không banner, tuổi thọ ngắn để tự sửa.
export async function getSiteBanners(): Promise<SiteBanner[]> {
  "use cache";
  cacheTag(BANNER_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  if (process.env.NEXT_PHASE === "phase-production-build") return [];
  return fetchSiteBanners();
}

export async function fetchSiteBanners(doFetch: typeof fetch = fetch): Promise<SiteBanner[]> {
  const origin = process.env.API_ORIGIN ?? "http://localhost:8080";
  const init = { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(1_500) };
  try {
    const response = await doFetch(`${origin}/api/banners`, init);
    if (response.status === 200) return parseBanners(await response.json());
    if (response.status !== 404) return [];
    // API cũ (trong lúc deploy blue-green) chưa có /api/banners: một banner cho mọi người như trước.
    const legacy = await doFetch(`${origin}/api/banner`, { ...init, signal: AbortSignal.timeout(1_500) });
    const banner = legacy.status === 200 ? parseBanner(await legacy.json()) : null;
    return banner ? [banner] : [];
  } catch {
    return [];
  }
}
