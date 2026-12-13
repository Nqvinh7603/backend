import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { parseMenu } from "../menu-parse";
import type { MenuApiItem } from "../nav";

export const MENU_TAG = "site-menu";

// Menu khách (GET /api/menu không cookie) đọc trên server cho HTML đầu, một bản cache cho cả site như banner: sidebar vẽ
// ngay đúng các mục đã ra mắt thay vì menu tĩnh rồi chèn thêm khi /api/menu về (layout shift). Thành viên vẫn hỏi lại
// /api/menu ở trình duyệt cho các mục riêng của họ. Lúc build (CI không thấy API), API chậm hay lỗi: null = menu tĩnh.
export async function getSiteMenu(): Promise<MenuApiItem[] | null> {
  "use cache";
  cacheTag(MENU_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  return fetchSiteMenu();
}

export async function fetchSiteMenu(doFetch: typeof fetch = fetch): Promise<MenuApiItem[] | null> {
  const origin = process.env.API_ORIGIN ?? "http://localhost:8080";
  try {
    const response = await doFetch(`${origin}/api/menu`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(1_500) });
    return response.ok ? parseMenu(await response.json()) : null;
  } catch {
    return null;
  }
}
