// GET /api/me/notifications (API: module notification, V96).
export type Category = "account" | "study" | "news" | "community" | "staff";
export type Notification = { id: number; category: Category; kind: string; title: string; body?: string | null; href?: string | null; createdAt: string; read: boolean };
export type NotificationPage = { items: Notification[]; next?: number | null; unread: number };
export type NotificationSetting = { category: Exclude<Category, "account">; on: boolean };

// API đếm tới 100 rồi dừng.
export const badge = (unread: number) => (unread <= 0 ? "" : unread > 99 ? "99+" : String(unread));

// Chỉ mở trang của chính site (API đã chặn, đây là lớp thứ hai).
export const safeHref = (href?: string | null) => (href && /^\/(?![/\\])/.test(href) ? href : null);
