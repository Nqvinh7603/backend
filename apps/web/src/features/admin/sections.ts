import { localePath, type Locale } from "@/lib/i18n";
import { has, type Actor } from "./rbac";

// Khu quản trị (06/12/2026, phương án A chủ dự án duyệt: "rối, tùm lum; bảng phải mở ra Tất cả rồi phân trang"): năm trang
// trong nhóm Quản trị của sidebar chính (features/shell/nav.ts), tối đa hai tầng: mục sidebar, rồi hàng tab chỉ ở Nội dung
// và Cài đặt. Người dùng, Đơn hàng là một bảng (lọc bằng ô chọn). Hoạt động và Nguồn là trang con của Tổng quan, mở từ khối
// của Tổng quan (không có hàng tab). Tab là một URL riêng, không phải cột menu thứ hai. Quyền thật do Spring Boot kiểm,
// ở đây chỉ để không bày mục vô dụng.

// Số việc đang chờ, đọc từ GET /api/admin/summary (null = không có quyền xem).
export type BadgeKey = "paymentsClaimed" | "proRequestsPending" | "commentsReported" | "alertsOpen" | "contributionsPending" | "bugReportsNew";
export type AdminSummary = Partial<Record<BadgeKey | "usersTotal" | "usersNew7d" | "usersOnline" | "proActive" | "revenueMonthVnd", number | null>>;

export const ADMIN_AREAS = ["overview", "people", "orders", "courses", "content", "levelTest", "email", "access", "settings"] as const;
export type AdminArea = (typeof ADMIN_AREAS)[number];

// `sub`: trang con không nằm trên hàng tab (Hoạt động, Nguồn, Giới thiệu của Tổng quan); đầu trang có lối về trang gốc.
// `badges`: loại việc đang chờ của trang (ô số ở tab và sidebar).
type TabDef = { key: string; area: AdminArea; path: string; permissions: readonly string[]; badges?: readonly BadgeKey[]; sub?: boolean };

// Thứ tự trong mảng là thứ tự tab; tab đầu của mỗi trang nằm ở URL gốc của trang. Tổng quan (khoá "overview", /admin/)
// mở được với bất kỳ quyền quản trị nào.
export const ADMIN_TABS = [
  { key: "activity", area: "overview", path: "/admin/activity/", permissions: ["analytics.read"], sub: true },
  { key: "sources", area: "overview", path: "/admin/sources/", permissions: ["analytics.read"], sub: true },
  { key: "referrals", area: "overview", path: "/admin/referrals/", permissions: ["analytics.read"], sub: true },
  // Chi phí AI chấm phỏng vấn thử (12/12/2026): chi tiêu tháng / ngày so với trần, ai dùng nhiều, công tắc tạm dừng.
  { key: "aiSpend", area: "overview", path: "/admin/ai-interview/", permissions: ["analytics.read"], sub: true },
  { key: "people", area: "people", path: "/admin/people/", permissions: ["users.read"] },
  { key: "orders", area: "orders", path: "/admin/orders/", permissions: ["orders.view", "members.approve"], badges: ["paymentsClaimed", "proRequestsPending"] },
  // Khoá học (26/12/2026): bao nhiêu người tham gia từng khoá, những ai, học tới đâu.
  { key: "courses", area: "courses", path: "/admin/courses/", permissions: ["users.read"] },
  { key: "moderation", area: "content", path: "/admin/content/", permissions: ["comments.moderate", "contributions.review"], badges: ["commentsReported", "contributionsPending"] },
  // Góp ý & báo lỗi (12/12/2026): từ nút nổi, bảng của Otto và chân trang; ô số = báo cáo còn Mới.
  { key: "feedback", area: "content", path: "/admin/content/feedback/", permissions: ["contributions.review"], badges: ["bugReportsNew"] },
  { key: "contentStatus", area: "content", path: "/admin/content/status/", permissions: ["content.manage"] },
  // Email (07/12/2026): Tổng quan (hạn mức Resend, người nhận) · Tự động (bật/tắt, xem mẫu, gửi thử) · Chiến dịch (bản tin bài
  // mới, ưu đãi, thông báo; dời Bản tin từ Cài đặt vào đây) · Nhật ký gửi. Xem: users.read hoặc newsletter.send.
  // Kiểm tra trình độ (11/12/2026, mục riêng ở sidebar thay cho trang con của Tổng quan): Tổng quan (số liệu theo khoảng
  // ngày, kết quả theo chủ đề) · Bài làm (ai làm, điểm, lọc, ngăn chi tiết) · Bảng xếp hạng tuần · Giải thưởng (thu hồi được) ·
  // Đề thi.
  { key: "levelTest", area: "levelTest", path: "/admin/level-test/", permissions: ["analytics.read"] },
  { key: "levelTestAttempts", area: "levelTest", path: "/admin/level-test/attempts/", permissions: ["analytics.read"] },
  { key: "levelTestBoard", area: "levelTest", path: "/admin/level-test/board/", permissions: ["analytics.read"] },
  { key: "levelTestPrizes", area: "levelTest", path: "/admin/level-test/prizes/", permissions: ["analytics.read"] },
  // Đề thi (12/12/2026): mọi câu vòng 1 / bài code vòng 2 mà đề có thể bốc, số liệu từng câu; bật / tắt cần content.manage.
  { key: "levelTestBank", area: "levelTest", path: "/admin/level-test/bank/", permissions: ["analytics.read"] },
  { key: "email", area: "email", path: "/admin/email/", permissions: ["users.read", "newsletter.send"] },
  { key: "emailAutomations", area: "email", path: "/admin/email/automations/", permissions: ["users.read", "newsletter.send"] },
  { key: "campaigns", area: "email", path: "/admin/email/campaigns/", permissions: ["users.read", "newsletter.send"] },
  { key: "emailLog", area: "email", path: "/admin/email/log/", permissions: ["users.read", "newsletter.send"] },
  // Phân quyền (10/12/2026): ai thấy tính năng chưa ra mắt (thay biến môi trường + deploy) và menu sidebar.
  { key: "features", area: "access", path: "/admin/access/", permissions: ["features.manage"] },
  { key: "menu", area: "access", path: "/admin/access/menu/", permissions: ["menu.manage"] },
  // Vai trò × quyền (ma trận sửa được) và nhật ký các thay đổi về quyền (10/12/2026).
  { key: "roles", area: "access", path: "/admin/access/roles/", permissions: ["roles.manage", "roles.assign"] },
  { key: "accessAudit", area: "access", path: "/admin/access/audit/", permissions: ["audit.read"] },
  { key: "plans", area: "settings", path: "/admin/settings/", permissions: ["plans.manage"] },
  { key: "banner", area: "settings", path: "/admin/settings/banner/", permissions: ["settings.manage"] },
  // Lời mời (vai trò dời sang Phân quyền › Vai trò, 10/12/2026); khoá "access" giữ cho URL cũ.
  { key: "access", area: "settings", path: "/admin/settings/access/", permissions: ["invites.manage"] },
  { key: "alerts", area: "settings", path: "/admin/settings/alerts/", permissions: ["orders.view"], badges: ["alertsOpen"] },
  { key: "audit", area: "settings", path: "/admin/settings/audit/", permissions: ["audit.read"] },
  { key: "system", area: "settings", path: "/admin/settings/system/", permissions: ["settings.manage"] },
] as const satisfies readonly TabDef[];

export type AdminTabKey = (typeof ADMIN_TABS)[number]["key"];
export type AdminPageKey = "overview" | AdminTabKey;
export type AdminTab = TabDef & { key: AdminTabKey };

// Có ít nhất một quyền này thì sidebar hiện nhóm Quản trị (và Tổng quan mở được).
export const ADMIN_PERMISSIONS: string[] = [...new Set(ADMIN_TABS.flatMap((tab) => tab.permissions))];
// Quyền đọc được ít nhất một con số của /api/admin/summary (khớp @PreAuthorize ở AdminSummaryController).
export const SUMMARY_PERMISSIONS = ["orders.view", "members.approve", "comments.moderate", "contributions.review", "users.read"];
// Mọi loại việc đang chờ, theo thứ tự gấp: tiền của người đọc, người chờ mở Pro, kiểm duyệt, cảnh báo.
export const ALL_BADGES: readonly BadgeKey[] = ["paymentsClaimed", "proRequestsPending", "commentsReported", "contributionsPending", "bugReportsNew", "alertsOpen"];

const TABS: readonly AdminTab[] = ADMIN_TABS;

export function tabByKey(key: AdminTabKey): AdminTab {
  return TABS.find((tab) => tab.key === key)!;
}

export function areaOf(key: AdminPageKey): AdminArea {
  return key === "overview" ? "overview" : tabByKey(key).area;
}

// Trang con của Tổng quan (không có trên hàng tab).
export function isSubPage(key: AdminPageKey): boolean {
  return key !== "overview" && Boolean(tabByKey(key).sub);
}

// Mọi trang của một mục, theo thứ tự (Tổng quan đứng đầu mục Tổng quan).
export function areaPages(area: AdminArea): AdminPageKey[] {
  const keys = TABS.filter((tab) => tab.area === area).map((tab) => tab.key);
  return area === "overview" ? ["overview", ...keys] : keys;
}

// Các tab của hàng tab: trang con không tính.
export function areaTabs(area: AdminArea): AdminPageKey[] {
  return areaPages(area).filter((key) => !isSubPage(key));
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

// Quyền mở được ít nhất một trang của mục (mục sidebar hiện khi có một trong số này).
export function areaPermissions(area: AdminArea): string[] {
  return [...new Set(areaPages(area).flatMap((key) => permissionsOf(key)))];
}

// Loại việc đang chờ của cả mục: ô số ở sidebar là tổng. Tổng quan = mọi việc đang chờ.
export function areaBadges(area: AdminArea): BadgeKey[] {
  if (area === "overview") return [...ALL_BADGES];
  return TABS.flatMap((tab) => (tab.area === area && tab.badges ? [...tab.badges] : []));
}

export function badgesOf(key: AdminPageKey): readonly BadgeKey[] {
  if (key === "overview") return [];
  return tabByKey(key).badges ?? [];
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

// Một URL cũ → trang mới, kèm bộ lọc tương đương (tab cũ thành bộ lọc của bảng mới).
export type LegacyTarget = { key: AdminPageKey; query?: Record<string, string> };

// URL cũ → trang mới. Đường dẫn đã chuẩn hoá: bỏ /en, không dấu / cuối. Gồm URL của bản năm trang (05/12/2026) và các
// bản trước. /admin, /admin/people, /admin/content, /admin/sources, /admin/settings còn là trang thật nên không có ở đây
// (/admin/content giờ là Bình luận & đóng góp; /admin/settings là Cài đặt).
export const LEGACY_ADMIN_PATHS: Record<string, LegacyTarget> = {
  // Bản tin nằm ở Cài đặt tới 07/12/2026.
  "/admin/settings/newsletter": { key: "campaigns" },
  // Bản năm trang (05/12/2026).
  "/admin/people/activity": { key: "activity" },
  "/admin/people/pro": { key: "people", query: { plan: "pro" } },
  "/admin/people/newsletter": { key: "people", query: { consent: "yes" } },
  "/admin/people/admins": { key: "people", query: { role: "staff" } },
  "/admin/people/invites": { key: "access" },
  "/admin/people/roles": { key: "roles" },
  "/admin/payments": { key: "orders", query: { kind: "order" } },
  "/admin/payments/requests": { key: "orders", query: { kind: "request" } },
  "/admin/payments/plans": { key: "plans" },
  "/admin/payments/vouchers": { key: "plans" },
  "/admin/content/comments": { key: "moderation", query: { type: "comment" } },
  "/admin/content/contributions": { key: "moderation", query: { type: "contribution" } },
  "/admin/content/newsletter": { key: "campaigns" },
  "/admin/system": { key: "alerts" },
  "/admin/system/audit": { key: "audit" },
  "/admin/system/settings": { key: "system" },
  "/admin/system/banner": { key: "banner" },
  // Trước 05/12/2026.
  "/admin/users": { key: "people" },
  "/admin/roles": { key: "roles" },
  "/admin/invites": { key: "access" },
  "/admin/pro": { key: "orders" },
  "/admin/pro/orders": { key: "orders", query: { kind: "order" } },
  "/admin/pro/requests": { key: "orders", query: { kind: "request" } },
  "/admin/pro/members": { key: "people", query: { plan: "pro" } },
  "/admin/pro/plans": { key: "plans" },
  "/admin/comments": { key: "moderation", query: { type: "comment" } },
  "/admin/contributions": { key: "moderation", query: { type: "contribution" } },
  "/admin/newsletter": { key: "campaigns" },
  "/admin/alerts": { key: "alerts" },
  "/admin/audit": { key: "audit" },
};

// Link cũ /admin/?tab=<tab> (một trang nhiều tab, trước 27/11/2026).
const LEGACY_TABS: Record<string, LegacyTarget> = {
  users: { key: "people" },
  invites: { key: "access" },
  contributions: { key: "moderation", query: { type: "contribution" } },
  roles: { key: "roles" },
  content: { key: "contentStatus" },
  newsletter: { key: "campaigns" },
  comments: { key: "moderation", query: { type: "comment" } },
  pro: { key: "orders", query: { kind: "request" } },
  alerts: { key: "alerts" },
  settings: { key: "system" },
  audit: { key: "audit" },
};

// Tham số lọc cũ đổi tên: ?filter=REPORTED|HIDDEN của Bình luận cũ là "cần xử lý" của bảng Nội dung mới.
function translateLegacyQuery(target: LegacyTarget, rest: URLSearchParams): URLSearchParams {
  const query = new URLSearchParams(target.query);
  for (const [name, value] of rest) {
    if (target.key === "moderation" && name === "filter") {
      if (value === "REPORTED" || value === "HIDDEN") query.set("status", "action");
      continue;
    }
    if (!query.has(name)) query.set(name, value);
  }
  return query;
}

// path đã chuẩn hoá (bỏ /en, không dấu / cuối, như normalizeGatePath). Trả URL mới (giữ /en, bộ lọc tương đương và các
// tham số khác), hoặc null khi không phải link cũ. ?tab= lạ thì về Tổng quan, bỏ ?tab.
export function legacyAdminRedirect(normalizedPath: string, search: URLSearchParams, locale: Locale): string | null {
  let target: LegacyTarget | undefined = LEGACY_ADMIN_PATHS[normalizedPath];
  const rest = new URLSearchParams(search);
  if (!target && normalizedPath === "/admin" && search.has("tab")) {
    target = LEGACY_TABS[search.get("tab") ?? ""] ?? { key: "overview" };
    rest.delete("tab");
  }
  if (!target) return null;
  const query = translateLegacyQuery(target, rest).toString();
  return `${localePath(locale, pagePath(target.key))}${query ? `?${query}` : ""}`;
}
