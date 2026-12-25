import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { parseSiteOwner, SITE_OWNER_TAG, type SiteOwner } from "./site-owner";

// Đọc trên server và cache như banner (features/banner/server.ts): có sẵn trong HTML nên chân trang không nhảy. Chưa điền, API lỗi
// hay đang build thì không có khối này; bản cache tự làm mới sau tối đa 5 phút.
export async function getSiteOwner(): Promise<SiteOwner | null> {
  "use cache";
  cacheTag(SITE_OWNER_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  try {
    const response = await fetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/site-owner`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(1_500) });
    return response.status === 200 ? parseSiteOwner(await response.json()) : null;
  } catch {
    return null;
  }
}
