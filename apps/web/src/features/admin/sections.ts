import { localePath, type Locale } from "@/lib/i18n";
import { has, type Actor } from "./rbac";

// Khu quản trị (05/12/2026, chủ dự án: "16 mục quá nhiều"): năm trang trong nhóm Quản trị của sidebar chính
// (features/shell/nav.ts), mỗi trang có hàng tab ngang trong đầu trang. Tab là một URL riêng (/admin/people/pro/),
// không phải cột menu thứ hai. Tab hiện khi người xem có ít nhất một quyền trong danh sách; trang không còn tab nào thì ẩn.
// Quyền thật do Spring Boot kiểm, ở đây chỉ để không bày tab vô dụng.

// Số việc đang chờ của một tab, đọc từ GET /api/admin/summary (null = không có quyền xem).
export type BadgeKey = "paymentsClaimed" | "proRequestsPending" | "commentsReported" | "alertsOpen" | "contributionsPending";
export type AdminSummary = Partial<Record<BadgeKey | "usersTotal" | "usersNew7d" | "proActive" | "revenueMonthVnd", number | null>>;

export const ADMIN_AREAS = ["overview", "people", "payments", "content", "system"] as const;
export type AdminArea = (typeof ADMIN_AREAS)[number];

type TabDef = { key: string; area: AdminArea; path: string; permissions: readonly string[]; badge?: BadgeKey; filter?: Record<string, string> };

// Thứ tự trong mảng là thứ tự tab; tab đầu của mỗi trang nằm ở URL gốc của trang. Tổng quan (khoá "overview", /admin/)
// đứng trước Nguồn và mở được với bất kỳ quyền quản trị nào. `filter`: bộ lọc mở sẵn khi đi từ thẻ việc cần làm ở Tổng quan.
export const ADMIN_TABS = [
  { key: "sources", area: "overview", path: "/admin/sources/", permissions: ["users.read"] },
  { key: "people", area: "people", path: "/admin/people/", permissions: ["users.read"] },
  { key: "peopleActivity", area: "people", path: "/admin/people/activity/", permissions: ["users.read"] },
  { key: "peoplePro", area: "people", path: "/admin/people/pro/", permissions: ["users.read"] },
  { key: "peopleNewsletter", area: "people", path: "/admin/people/newsletter/", permissions: ["users.read"] },
  { key: "peopleAdmins", area: "people", path: "/admin/people/admins/", permissions: ["users.read"] },
  { key: "invites", area: "people", path: "/admin/people/invites/", permissions: ["invites.manage"] },
  { key: "roles", area: "people", path: "/admin/people/roles/", permissions: ["roles.manage", "roles.assign"] },
  { key: "proOrders", area: "payments", path: "/admin/payments/", permissions: ["members.approve"], badge: "paymentsClaimed", filter: { status: "PAID_CLAIMED" } },
  { key: "proRequests", area: "payments", path: "/admin/payments/requests/", permissions: ["members.approve"], badge: "proRequestsPending", filter: { status: "PENDING" } },
  { key: "proPlans", area: "payments", path: "/admin/payments/plans/", permissions: ["members.approve"] },
  { key: "proVouchers", area: "payments", path: "/admin/payments/vouchers/", permissions: ["members.approve"] },
  { key: "content", area: "content", path: "/admin/content/", permissions: ["content.manage"] },
  { key: "comments", area: "content", path: "/admin/content/comments/", permissions: ["comments.moderate"], badge: "commentsReported", filter: { filter: "REPORTED" } },
  { key: "contributions", area: "content", path: "/admin/content/contributions/", permissions: ["contributions.review"], badge: "contributionsPending", filter: { status: "PENDING" } },
  { key: "newsletter", area: "content", path: "/admin/content/newsletter/", permissions: ["newsletter.send"] },
  { key: "alerts", area: "system", path: "/admin/system/", permissions: ["members.approve"], badge: "alertsOpen", filter: { status: "OPEN" } },
  { key: "audit", area: "system", path: "/admin/system/audit/", permissions: ["audit.read"] },
  { key: "settings", area: "system", path: "/admin/system/settings/", permissions: ["settings.manage"] },
  { key: "banner", area: "system", path: "/admin/system/banner/", permissions: ["settings.manage"] },
] as const satisfies readonly TabDef[];

export type AdminTabKey = (typeof ADMIN_TABS)[number]["key"];
export type AdminPageKey = "overview" | AdminTabKey;
export type AdminTab = TabDef & { key: AdminTabKey };

// Có ít nhất một quyền này thì sidebar hiện nhóm Quản trị (và Tổng quan mở được).
export const ADMIN_PERMISSIONS: string[] = [...new Set(ADMIN_TABS.flatMap((tab) => tab.permissions))];
// Quyền đọc được ít nhất một con số của /api/admin/summary (khớp @PreAuthorize ở AdminSummaryController).
export const SUMMARY_PERMISSIONS = ["members.approve", "comments.moderate", "contributions.review", "users.read"];

const TABS: readonly AdminTab[] = ADMIN_TABS;

export function tabByKey(key: AdminTabKey): AdminTab {
  return TABS.find((tab) => tab.key === key)!;
}

export function areaOf(key: AdminPageKey): AdminArea {
  return key === "overview" ? "overview" : tabByKey(key).area;
}

// Các tab của một trang, theo thứ tự (Tổng quan đứng đầu trang Tổng quan).
export function areaTabs(area: AdminArea): AdminPageKey[] {
  const keys = TABS.filter((tab) => tab.area === area).map((tab) => tab.key);
  return area === "overview" ? ["overview", ...keys] : keys;
}

export function permissionsOf(key: AdminPageKey): readonly string[] {
  return key === "overview" ? ADMIN_PERMISSIONS : tabByKey(key).permissions;
}

export function canOpen(actor: Actor | null | undefined, key: AdminPageKey) {
  return permissionsOf(key).some((permission) => has(actor, permission));
}

export function visibleTabs(actor: Actor | null | undefined, area: AdminArea): AdminPageKey[] {
  return areaTabs(area).filter((key) => canOpen(actor, key));
}

// Quyền mở được ít nhất một tab của trang (mục sidebar hiện khi có một trong số này).
export function areaPermissions(area: AdminArea): string[] {
  return [...new Set(areaTabs(area).flatMap((key) => permissionsOf(key)))];
}

// Loại việc đang chờ của cả trang: ô số ở sidebar là tổng các tab.
export function areaBadges(area: AdminArea): BadgeKey[] {
  return TABS.flatMap((tab) => (tab.area === area && tab.badge ? [tab.badge] : []));
}

export function badgeOf(key: AdminPageKey): BadgeKey | undefined {
  if (key === "overview") return undefined;
  return tabByKey(key).badge;
}

export function pagePath(key: AdminPageKey) {
  return key === "overview" ? "/admin/" : tabByKey(key).path;
}

export function areaPath(area: AdminArea) {
  return pagePath(areaTabs(area)[0]);
}

export function pageHref(locale: Locale, key: AdminPageKey, query?: Record<string, string>) {
  const search = query && Object.keys(query).length > 0 ? `?${new URLSearchParams(query)}` : "";
  return `${localePath(locale, pagePath(key))}${search}`;
}

// URL cũ (trước 05/12/2026) → tab mới. Đường dẫn đã chuẩn hoá: bỏ /en, không dấu / cuối.
// /admin/content và /admin/sources giữ nguyên URL nên không có ở đây.
export const LEGACY_ADMIN_PATHS: Record<string, AdminPageKey> = {
  "/admin/users": "people",
  "/admin/roles": "roles",
  "/admin/invites": "invites",
  "/admin/pro": "proOrders",
  "/admin/pro/orders": "proOrders",
  "/admin/pro/requests": "proRequests",
  "/admin/pro/members": "peoplePro",
  "/admin/pro/plans": "proPlans",
  "/admin/comments": "comments",
  "/admin/contributions": "contributions",
  "/admin/newsletter": "newsletter",
  "/admin/alerts": "alerts",
  "/admin/audit": "audit",
  "/admin/settings": "settings",
};

// Link cũ /admin/?tab=<tab> (một trang nhiều tab, trước 27/11/2026). Tab Pro cũ mở sẵn Yêu cầu Pro.
const LEGACY_TABS: Record<string, AdminPageKey> = {
  users: "people",
  invites: "invites",
  contributions: "contributions",
  roles: "roles",
  content: "content",
  newsletter: "newsletter",
  comments: "comments",
  pro: "proRequests",
  alerts: "alerts",
  settings: "settings",
  audit: "audit",
};

// path đã chuẩn hoá (bỏ /en, không dấu / cuối, như normalizeGatePath). Trả URL mới (giữ /en và các tham số khác),
// hoặc null khi không phải link cũ. ?tab= lạ thì về Tổng quan, bỏ ?tab.
export function legacyAdminRedirect(normalizedPath: string, search: URLSearchParams, locale: Locale): string | null {
  let key: AdminPageKey | undefined = LEGACY_ADMIN_PATHS[normalizedPath];
  const rest = new URLSearchParams(search);
  if (!key && normalizedPath === "/admin" && search.has("tab")) {
    key = LEGACY_TABS[search.get("tab") ?? ""] ?? "overview";
    rest.delete("tab");
  }
  if (!key) return null;
  const query = rest.toString();
  return `${localePath(locale, pagePath(key))}${query ? `?${query}` : ""}`;
}
