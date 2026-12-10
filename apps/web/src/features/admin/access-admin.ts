import { widens, type Audience } from "@/features/access/audience";
import type { MenuBadge } from "@/features/shell/nav";

// Dữ liệu và luật nhỏ của khu Phân quyền (/admin/access): bảng Tính năng (feature_flag) và bảng Menu (menu_item).
// API kiểm lại mọi thứ; ở đây chỉ để giao diện hỏi xác nhận đúng lúc và sắp thứ tự.

// GET /api/admin/features. pinnedBy: biến môi trường đang ghim cờ (bảng bị bỏ qua), null khi bảng quyết.
export type AdminFlag = { key: string; audience: Audience; stored: Audience; launchAudience: Audience; audiences: Audience[]; pinnedBy?: string | null; note: string; updatedBy?: string | null; updatedAt: string };

// GET /api/admin/menu.
export type AdminMenuItem = { key: string; group: "main" | "mine"; labelVi: string; labelEn: string; path: string; icon: string; sortOrder: number; visible: boolean; badge?: MenuBadge | null; audience: Audience; flag?: string | null; permission?: string | null; updatedAt: string };

export const MENU_GROUPS = ["main", "mine"] as const;

// Hỏi xác nhận "Ra mắt" khi đổi sang Mọi người, hoặc khi lần đầu mở tới nhóm ra mắt của cờ (Review PR: thành viên).
export function isLaunch(flag: Pick<AdminFlag, "audience" | "launchAudience">, next: Audience) {
  if (!widens(flag.audience, next)) return false;
  return next === "EVERYONE" || next === flag.launchAudience;
}

// Đã ra mắt: đang mở cho nhóm ra mắt của cờ hoặc rộng hơn.
export function isLaunched(flag: Pick<AdminFlag, "audience" | "launchAudience">) {
  return flag.audience === flag.launchAudience || widens(flag.launchAudience, flag.audience);
}

export function itemsOf(items: readonly AdminMenuItem[], group: AdminMenuItem["group"]) {
  return items.filter((item) => item.group === group).sort((a, b) => a.sortOrder - b.sortOrder || a.key.localeCompare(b.key));
}

// Thứ tự mới khi đẩy mục ở `index` lên (-1) hay xuống (+1); ra ngoài mép thì giữ nguyên.
export function moved(keys: readonly string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta;
  if (index < 0 || index >= keys.length || target < 0 || target >= keys.length) return [...keys];
  const next = [...keys];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

// Thân PUT /api/admin/menu/{key}: gửi đủ mọi trường sửa được.
export function settingsOf(item: AdminMenuItem) {
  return { visible: item.visible, badge: item.badge ?? null, audience: item.audience, flag: item.flag ?? null, permission: item.permission ?? null };
}
