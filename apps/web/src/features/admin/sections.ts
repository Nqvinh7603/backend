import { localePath, type Locale } from "@/lib/i18n";
import { has, type Actor } from "./rbac";

// Khu quản trị chia thành mục, mỗi mục một URL (/admin/users/, /admin/pro/orders/…), gom thành nhóm ở menu trái.
// Mỗi mục hiện khi người xem có ít nhất một quyền trong danh sách; nhóm không còn mục nào thì ẩn.
// Quyền thật do Spring Boot kiểm, ở đây chỉ để không bày mục vô dụng.

// Số việc đang chờ của một mục, đọc từ GET /api/admin/summary (null = không có quyền xem).
export type BadgeKey = "paymentsClaimed" | "proRequestsPending" | "commentsReported" | "alertsOpen" | "contributionsPending";
export type AdminSummary = Partial<Record<BadgeKey | "usersTotal" | "usersNew7d" | "proActive" | "revenueMonthVnd", number | null>>;

export const ADMIN_GROUPS = ["overview", "people", "pro", "content", "newsletter", "system"] as const;
export type AdminGroup = (typeof ADMIN_GROUPS)[number];

type SectionDef = { key: string; path: string; group: AdminGroup; permissions: readonly string[]; badge?: BadgeKey; filter?: Record<string, string> };

// Thứ tự trong mảng là thứ tự trên menu. `filter`: bộ lọc mở sẵn khi đi từ thẻ việc cần làm ở Tổng quan.
export const ADMIN_SECTIONS = [
  { key: "users", path: "/admin/users/", group: "people", permissions: ["users.read"] },
  { key: "roles", path: "/admin/roles/", group: "people", permissions: ["roles.manage", "roles.assign"] },
  { key: "invites", path: "/admin/invites/", group: "people", permissions: ["invites.manage"] },
  { key: "proOrders", path: "/admin/pro/orders/", group: "pro", permissions: ["members.approve"], badge: "paymentsClaimed", filter: { status: "PAID_CLAIMED" } },
  { key: "proRequests", path: "/admin/pro/requests/", group: "pro", permissions: ["members.approve"], badge: "proRequestsPending", filter: { status: "PENDING" } },
  { key: "proMembers", path: "/admin/pro/members/", group: "pro", permissions: ["members.approve"] },
  { key: "proPlans", path: "/admin/pro/plans/", group: "pro", permissions: ["members.approve"] },
  { key: "content", path: "/admin/content/", group: "content", permissions: ["content.manage"] },
  { key: "comments", path: "/admin/comments/", group: "content", permissions: ["comments.moderate"], badge: "commentsReported", filter: { filter: "REPORTED" } },
  { key: "contributions", path: "/admin/contributions/", group: "content", permissions: ["contributions.review"], badge: "contributionsPending", filter: { status: "PENDING" } },
  { key: "newsletter", path: "/admin/newsletter/", group: "newsletter", permissions: ["newsletter.send"] },
  { key: "alerts", path: "/admin/alerts/", group: "system", permissions: ["members.approve"], badge: "alertsOpen", filter: { status: "OPEN" } },
  { key: "audit", path: "/admin/audit/", group: "system", permissions: ["audit.read"] },
  { key: "settings", path: "/admin/settings/", group: "system", permissions: ["settings.manage"] },
] as const satisfies readonly SectionDef[];

export type AdminSectionKey = (typeof ADMIN_SECTIONS)[number]["key"];
export type AdminPageKey = "overview" | AdminSectionKey;
export type AdminSection = SectionDef & { key: AdminSectionKey };

// Có ít nhất một quyền này thì sidebar hiện mục Quản trị (và Tổng quan mở được).
export const ADMIN_PERMISSIONS: string[] = [...new Set(ADMIN_SECTIONS.flatMap((section) => section.permissions))];
// Quyền đọc được ít nhất một con số của /api/admin/summary (khớp @PreAuthorize ở AdminSummaryController).
export const SUMMARY_PERMISSIONS = ["members.approve", "comments.moderate", "contributions.review", "users.read"];

const SECTIONS: readonly AdminSection[] = ADMIN_SECTIONS;

export function sectionByKey(key: AdminSectionKey): AdminSection {
  return SECTIONS.find((section) => section.key === key)!;
}

export function canOpen(actor: Actor | null | undefined, key: AdminPageKey) {
  const permissions = key === "overview" ? ADMIN_PERMISSIONS : sectionByKey(key).permissions;
  return permissions.some((permission) => has(actor, permission));
}

export function visibleSections(actor: Actor | null | undefined): AdminSectionKey[] {
  return SECTIONS.filter((section) => canOpen(actor, section.key)).map((section) => section.key);
}

// Nhóm của menu trái: Tổng quan luôn đứng đầu (khi có quyền quản trị nào đó), nhóm rỗng bị bỏ.
export function navGroupsFor(actor: Actor | null | undefined): { group: AdminGroup; items: AdminPageKey[] }[] {
  if (!canOpen(actor, "overview")) return [];
  const visible = visibleSections(actor);
  return ADMIN_GROUPS.map((group) => ({ group, items: group === "overview" ? (["overview"] as AdminPageKey[]) : visible.filter((key) => sectionByKey(key).group === group) })).filter((entry) => entry.items.length > 0);
}

export function pagePath(key: AdminPageKey) {
  return key === "overview" ? "/admin/" : sectionByKey(key).path;
}

export function pageHref(locale: Locale, key: AdminPageKey, query?: Record<string, string>) {
  const search = query && Object.keys(query).length > 0 ? `?${new URLSearchParams(query)}` : "";
  return `${localePath(locale, pagePath(key))}${search}`;
}

// pathname đã bỏ /en. Mục có đường dài nhất khớp thắng; /admin/ (hay đường lạ dưới /admin) là Tổng quan.
export function pageForPath(pathname: string): AdminPageKey {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  const match = SECTIONS.filter((section) => path.startsWith(section.path)).sort((a, b) => b.path.length - a.path.length)[0];
  return match?.key ?? "overview";
}

export function badgeCount(summary: AdminSummary | undefined, key: AdminPageKey): number {
  if (key === "overview" || !summary) return 0;
  const badge = sectionByKey(key).badge;
  return badge ? (summary[badge] ?? 0) : 0;
}

// Link cũ /admin/?tab=<tab> (một trang nhiều tab, trước 27/11/2026) → URL của mục. Tab Pro cũ mở sẵn Yêu cầu Pro.
const LEGACY_TABS: Record<string, AdminSectionKey> = {
  users: "users",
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
// hoặc null khi không phải link cũ. Tab lạ thì về Tổng quan, bỏ ?tab.
export function legacyAdminRedirect(normalizedPath: string, search: URLSearchParams, locale: Locale): string | null {
  if (normalizedPath !== "/admin" || !search.has("tab")) return null;
  const key: AdminPageKey = LEGACY_TABS[search.get("tab") ?? ""] ?? "overview";
  const rest = new URLSearchParams(search);
  rest.delete("tab");
  const query = rest.toString();
  return `${localePath(locale, pagePath(key))}${query ? `?${query}` : ""}`;
}
