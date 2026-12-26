import { featureAccess, type FeatureAccess, type FeatureLaunch } from "@/features/access/feature-gate";
import type { EffectiveSession } from "@/features/access/view-as";
import { isHiddenRoute } from "@/features/companion/companion";

// Cổng của Vườn linh thú: cờ petGarden (bảng feature_flag, /admin/access). Chưa ra mắt thì ai không có cờ nhận 404 như trang
// không tồn tại, và không thấy mục nào trong menu; trang không có trong ô tìm kiếm hay sitemap.
export const GARDEN_PATH = "/me/garden/";

// path đã qua normalizeGatePath.
export function isGardenPath(path: string) {
  return path === "/me/garden" || path.startsWith(GARDEN_PATH);
}

export function gardenAccess(session: EffectiveSession | null, launch: FeatureLaunch | null = "closed"): FeatureAccess {
  return featureAccess(session, session?.petGarden === true, launch, { guestsBrowse: false });
}

// Con vật không chạy ở những trang Otto cũng ẩn (quản trị, thanh toán, phòng thi, phỏng vấn thử…) và ở phòng Đấu nhanh.
// path đã bỏ /en.
export function isPetHiddenRoute(path: string) {
  return isHiddenRoute(path) || path.startsWith("/interview/duel");
}
