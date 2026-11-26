"use client";

// Gọi Spring Boot qua /api (cùng origin, cookie phiên httpOnly). Lệnh ghi gửi kèm CSRF token đọc từ cookie XSRF-TOKEN.
// Vai trò hệ thống; vai trò tuỳ chỉnh có khoá riêng (A-Z, 0-9, _), nên ở mọi chỗ khoá vai trò là string.
export type SystemRoleKey = "OWNER" | "ADMIN" | "EDITOR" | "MEMBER";
export type UserStatus = "ACTIVE" | "DISABLED";
export type AdminUser = { id: number; email: string; name?: string; avatarUrl?: string; role: string; roleId: number; roleName?: string; roleRank: number; status: UserStatus; createdAt: string; lastLoginAt?: string };
// GET /api/admin/roles: vai trò kèm quyền và số thành viên đang giữ.
export type AdminRole = { id: number; key: string; name: string; description?: string; rank: number; system: boolean; permissions: string[]; members: number };
// GET /api/admin/permissions: danh mục quyền (mô tả tiếng Anh từ server; tiếng Việt nằm ở strings.ts).
export type PermissionInfo = { key: string; description: string };
// Danh sách phân trang của API: trang tính từ 0.
export type Page<T> = { items: T[]; page: number; size: number; total: number };
export type Invite = { id: string; invitedByEmail?: string; email: string; role: string; roleName?: string; expiresAt: string; createdAt?: string; acceptedAt?: string; revokedAt?: string; link?: string; status?: "pending" | "accepted" | "revoked" | "expired" | "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED" };
export type InvitePreview = { email: string; role: string; roleName?: string; expiresAt: string };
export type Contribution = {
  id: string;
  type: "FEEDBACK" | "QUESTION";
  postSlug?: string;
  locale: "vi" | "en";
  title: string;
  body: string;
  level?: "junior" | "mid" | "senior";
  answer?: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  reviewNote?: string;
  createdAt: string;
  authorName?: string;
  authorEmail?: string;
};
export type CommunityQuestion = { id: string; title: string; body: string; answer?: string; level?: string; authorName?: string; acceptedAt: string };
export type SignupMode = "OPEN" | "INVITE_ONLY";
export type AuditEntry = { id: string; actorId?: string; actorEmail?: string; action: string; target?: string; detail?: Record<string, unknown>; at: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    // Mã lỗi ổn định của API (ProblemDetail.error, vd. "unverified", "disabled"): giao diện rẽ nhánh theo mã này, không theo câu chữ.
    readonly code?: string,
    // Giây phải chờ (header Retry-After của 429 / 503), nếu có.
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

function csrfToken() {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") {
    const token = csrfToken();
    if (token) headers["X-XSRF-TOKEN"] = token;
  }
  const response = await fetch(`/api${path}`, { method, headers, credentials: "same-origin", body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { detail?: string; title?: string; error?: string } | null;
    const retryAfter = Number(response.headers.get("Retry-After"));
    throw new ApiError(response.status, problem?.detail ?? problem?.title ?? problem?.error ?? response.statusText, problem?.error, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined);
  }
  // 202/204 của các lệnh xác thực không có thân: chỉ đọc JSON khi có nội dung.
  const text = response.status === 204 ? "" : await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
