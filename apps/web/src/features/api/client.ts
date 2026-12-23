"use client";

import { IMPERSONATION_BLOCKED, IMPERSONATION_BLOCKED_EVENT, impersonationBlockedMessage } from "@/features/access/impersonation";
import type { ConsentSource } from "@/features/account/marketing";

// Gọi Spring Boot qua /api (cùng origin, cookie phiên httpOnly). Lệnh ghi gửi kèm CSRF token đọc từ cookie XSRF-TOKEN.
// Vai trò hệ thống; vai trò tuỳ chỉnh có khoá riêng (A-Z, 0-9, _), nên ở mọi chỗ khoá vai trò là string.
export type SystemRoleKey = "OWNER" | "ADMIN" | "EDITOR" | "MODERATOR" | "CONTRIBUTOR" | "MEMBER";
export type UserStatus = "ACTIVE" | "DISABLED";
// GET /api/admin/people: một dòng mỗi tài khoản, kèm vai trò, Pro đang chạy, bản tin và nguồn đăng ký.
// source: kỳ đang chạy hôm nay (REQUEST = cấp khi duyệt yêu cầu); primarySource: nguồn xếp hạng cao nhất trong các kỳ còn hạn
// (trả phí > tặng > mời bạn/đóng góp); paid: còn ít nhất một kỳ PAYMENT. expiresAt là mốc kết thúc (không tính).
// tier: gói đang chạy hôm nay; tierExpiresAt: hết gói đó (Max hết thì Pro chờ phía sau chạy tiếp). API cũ không có thì coi là Pro.
export type PersonPro = { source: EntitlementSource | "REQUEST"; expiresAt?: string | null; primarySource?: EntitlementSource | null; paid?: boolean; tier?: "PRO" | "MAX"; tierExpiresAt?: string | null };
export type Person = { id: number; email: string; name?: string | null; avatarUrl?: string | null; role: string; roleId: number; roleName?: string; roleRank: number; status: UserStatus; createdAt: string; lastLoginAt?: string | null; lastActiveDay?: string | null; newsletter: boolean; marketingConsentAt?: string | null; marketingConsentSource?: ConsentSource | null; marketingOptOutAt?: string | null; signupSource?: string | null; pro?: PersonPro | null; learned?: number; presenceAt?: string | null; online?: boolean; notebooks?: number };
// consented: số người đồng ý nhận email ưu đãi (API mới); API cũ chỉ có newsletter.
export type PeopleCounts = { all: number; pro: number; newsletter: number; admins: number; consented?: number };
export type PeoplePage = { items: Person[]; next?: string | null; total: number; counts: PeopleCounts };
// GET /api/admin/people/{id}/detail (chỉ OWNER, mỗi lần xem ghi audit): tóm tắt hoạt động, chỉ đọc. Bảng cá nhân chỉ có số đếm.
export type PersonDetail = {
  account: { id: number; email: string; name?: string | null; avatarUrl?: string | null; role: string; roleName?: string | null; status: UserStatus; createdAt: string; lastLoginAt?: string | null; lastSeenAt?: string | null; newsletter: boolean; auth: { google: boolean; password: boolean; passwordVerified: boolean; github?: string | null; githubLinkedAt?: string | null }; pro?: PersonPro | null; signup?: { source: string; recordedAt?: string | null } | null; lastImpersonatedAt?: string | null; presenceAt?: string | null; online?: boolean };
  onboarding?: { answerAt?: string | null; codeAt?: string | null; simulationAt?: string | null; completedAt?: string | null; dismissedAt?: string | null } | null;
  interview: { learnedCards: number; dueCards: number; recentViews: { question: string; title?: string | null; day: string; hits: number }[] };
  code: { exercises: number; solved: number; recent: { exercise: string; runs: number; submits: number; solvedAt?: string | null; lastAt: string }[] };
  trial: { kind: string; today: number; week: number }[];
  saved: { count: number; recent: { type: string; slug: string; title?: string | null; savedAt?: string | null }[] };
  boards: { boards: number; cards: number };
  funnel: { day: string; event: string; detail: string; at: string }[];
  payments: {
    orders: { code: string; plan: string; amountVnd: number; status: string; createdAt: string; confirmedAt?: string | null; cancelledAt?: string | null }[];
    requests: { id: number; status: string; createdAt: string; decidedAt?: string | null }[];
    referral: { invitedBy?: { id: number; name?: string | null; email: string } | null; referralStatus?: string | null; invites: number; rewarded: number };
    entitlements?: PersonGrant[];
  };
  activity: { day: string; count: number }[];
};
// Một kỳ Pro trong ngăn chi tiết (còn hạn hay đã qua), mới nhất trước.
export type PersonGrant = { id: number; source: EntitlementSource; startsAt: string; expiresAt?: string | null; active: boolean; revokedAt?: string | null; grantedBy?: { id: number; name?: string | null; email: string } | null; note?: string | null; orderId?: number | null; plan?: "PRO" | "MAX" };
// GET /api/admin/roles: vai trò kèm quyền và số thành viên đang giữ.
export type AdminRole = { id: number; key: string; name: string; description?: string; rank: number; system: boolean; permissions: string[]; members: number };
// GET /api/admin/permissions: danh mục quyền (mô tả tiếng Anh từ server; tiếng Việt nằm ở strings.ts).
// area: nhóm hàng trong ma trận vai trò × quyền; ownerOnly: chỉ vai trò OWNER giữ (server từ chối trao cho vai trò khác).
export type PermissionInfo = { key: string; description: string; area?: PermissionArea; ownerOnly?: boolean };
export type PermissionArea = "PEOPLE" | "ORDERS" | "CONTENT" | "EMAIL" | "ACCESS" | "SYSTEM";
// Danh sách phân trang của API: trang tính từ 0.
export type Page<T> = { items: T[]; page: number; size: number; total: number };
export type Invite = { id: string; invitedByEmail?: string; email: string; role: string; roleName?: string; expiresAt: string; createdAt?: string; acceptedAt?: string; revokedAt?: string; link?: string; status?: "pending" | "accepted" | "revoked" | "expired" | "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED" };
export type InvitePreview = { email: string; role: string; roleName?: string; expiresAt: string };
export type Contribution = {
  id: string;
  type: "FEEDBACK" | "QUESTION" | "POST";
  postSlug?: string;
  locale: "vi" | "en";
  title: string;
  body: string;
  level?: "junior" | "mid" | "senior";
  answer?: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  reviewNote?: string;
  createdAt: string;
  reviewedAt?: string;
  authorName?: string;
  authorEmail?: string;
  // Chương trình đóng góp (07/12/2026): program = gửi theo điều khoản người đóng góp; creditName rỗng = ẩn danh.
  program?: boolean;
  topic?: string;
  context?: string;
  creditName?: string;
  termsVersion?: string;
  termsAcceptedAt?: string;
  contentSlug?: string;
  rewardedAt?: string;
};
// GET /api/contributions/program: dữ liệu form gửi đóng góp.
export type ContributionProgram = { termsVersion: string; defaultCredit?: string; pending: number; maxPending: number; rewardDays: number };
// GET /api/admin/contributions/{id}/similar: gợi ý trùng theo độ giống tiêu đề (pg_trgm, 0..1).
export type SimilarItem = { kind: "question" | "post" | "contribution"; ref: string; topic?: string; title: string; score: number };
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

// keepalive: gửi được cả khi trang đang đóng (pagehide), dùng cho sự kiện phễu "rời trang".
export async function api<T>(path: string, init: { method?: string; body?: unknown; keepalive?: boolean } = {}): Promise<T> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") {
    const token = csrfToken();
    if (token) headers["X-XSRF-TOKEN"] = token;
  }
  const response = await fetch(`/api${path}`, { method, headers, credentials: "same-origin", keepalive: init.keepalive, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { detail?: string; title?: string; error?: string } | null;
    // Đang đăng nhập hộ mà thao tác bị API chặn: dải báo (features/shell/impersonation.tsx) hiện thông báo ngắn.
    if (problem?.error === IMPERSONATION_BLOCKED) {
      window.dispatchEvent(new Event(IMPERSONATION_BLOCKED_EVENT));
      throw new ApiError(403, impersonationBlockedMessage(document.documentElement.lang), IMPERSONATION_BLOCKED);
    }
    const retryAfter = Number(response.headers.get("Retry-After"));
    throw new ApiError(response.status, problem?.detail ?? problem?.title ?? problem?.error ?? response.statusText, problem?.error, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined);
  }
  // 202/204 của các lệnh xác thực không có thân: chỉ đọc JSON khi có nội dung.
  const text = response.status === 204 ? "" : await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// Pro (admin): /api/admin/pro/** (quyền members.approve). Mọi danh sách phân trang con trỏ {items, nextCursor}.
export type ProUser = { id: number; email: string; name?: string; avatarUrl?: string; rank: number };
export type ProRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type ProRequest = { id: number; user: ProUser; status: ProRequestStatus; goal?: string | null; profileUrl?: string | null; createdAt: string; decidedAt?: string | null; decidedByEmail?: string | null; decisionNote?: string | null };
export type EntitlementSource = "MANUAL" | "INVITE" | "PAYMENT" | "REFERRAL" | "CONTRIBUTION" | "GIFT";
export type ProMember = { id: number; user: ProUser; source: EntitlementSource; startsAt: string; expiresAt?: string | null; grantedByEmail?: string | null; note?: string | null; createdAt: string };
export type QuestionView = { question: string; level?: string; day: string; firstAt: string; lastAt?: string | null; hits: number; country?: string | null; ipHash?: string | null; sessionHash?: string | null };
export type ProAlertKind = "LIMIT_HIT" | "MULTI_COUNTRY" | "MULTI_SESSION" | "BURST" | "DUPLICATE_PAY";
export type ProAlert = { id: number; user: ProUser; kind: ProAlertKind; day: string; detail?: unknown; createdAt: string; acknowledgedAt?: string | null };
export type OrderStatus = "PENDING" | "PAID_CLAIMED" | "CONFIRMED" | "EXPIRED" | "CANCELLED";
// regularPriceVnd: giá gốc trước ưu đãi / mã giảm giá; providerRef: mã giao dịch của sao kê ngân hàng (null khi chưa khớp).
export type PaymentOrder = { id: number; code: string; user: ProUser; plan: string; amountVnd: number; regularPriceVnd?: number; months: number; days?: number; status: OrderStatus; promo?: boolean; voucherCode?: string | null; createdAt: string; expiresAt: string; claimedAt?: string | null; confirmedAt?: string | null; cancelledAt?: string | null; cancelReason?: string | null; providerRef?: string | null; bonusMonths?: number; tier?: "PRO" | "MAX" | "NOTEBOOK" | "COMBO" | "COURSE"; lifetimeDiscount?: boolean; notebook?: string | null; nudgedAt?: string | null; intentStage?: IntentStage | null; creditVnd?: number; creditDays?: number };
// Bước xa nhất người mua tới ở trang thanh toán (11/12/2026; trang tự tạo đơn khi mở): OPENED chỉ mở, QR đã thấy mã QR, COPIED đã chép nội dung CK / số tiền / số TK, CLAIMED bấm "Tôi đã chuyển".
export type IntentStage = "OPENED" | "QR" | "COPIED" | "CLAIMED";
// lifetime: gói trọn đời (chỉ đọc; API cũ không có). months của gói này là giá trị giữ chỗ, giữ nguyên khi lưu.
// days > 0: gói theo ngày (Pro 7 ngày), months khi đó là 0 và không sửa được.
// nextPriceVnd từ nextPriceFrom, availableUntil (ngừng bán): lịch đặt trong database, chỉ đọc; lưu gói không làm mất.
export type ProPlan = { code: string; nameVi: string; nameEn: string; priceVnd: number; months: number; days?: number; active: boolean; lifetime?: boolean; nextPriceVnd?: number | null; nextPriceFrom?: string | null; availableUntil?: string | null };
// startsOn / endsAt: ngày đầu / ngày cuối (giờ Việt Nam, gồm cả hai ngày); null = áp ngay / không hết. cap 1.000.000 = không giới hạn suất.
export type ProPromo = { planCode: string; priceVnd: number; cap: number; startsOn?: string | null; endsAt?: string | null; active: boolean; confirmedCount: number; remaining: number };
export type CursorPage<T> = { items: T[]; nextCursor?: string | null };
// Bảng Đơn hàng (GET /api/admin/pro/inbox): đơn thanh toán và yêu cầu Pro chung một bảng, dòng cần xử lý (pinned) ở đầu.
export type InboxItem = { kind: "ORDER"; pinned: boolean; order: PaymentOrder; request?: null } | { kind: "REQUEST"; pinned: boolean; request: ProRequest; order?: null };
// remindersSent / paidAfterReminder: email nhắc đơn tự động trong khoảng ngày (cả lịch sử khi không chọn ngày) và số đơn trả
// trong 24 giờ sau một lần nhắc (13/12/2026).
// summary: đơn thật của ô tìm kiếm (đã trả, đang chờ còn hạn, báo đã chuyển), không theo bộ lọc loại / trạng thái. API cũ không có.
export type InboxSummary = { paid: number; revenueVnd?: number; pending: number; claimed: number; requests?: number; unmatched?: number; pendingBrowsing?: number; remindersSent?: number; paidAfterReminder?: number };
export type InboxPage = Page<InboxItem> & { pinned: number; summary?: InboxSummary };
// Giao dịch ngân hàng chưa khớp đơn nào (GET /api/admin/pro/transfers): lý do và trạng thái xử lý.
export type BankTransferReason = "NO_CODE" | "UNKNOWN_CODE" | "AMOUNT" | "ALREADY_PAID";
export type BankTransfer = { id: number; providerRef: string; amountVnd: number; memo: string | null; orderCode: string | null; reason: BankTransferReason; status: "OPEN" | "MATCHED" | "HANDLED"; receivedAt: string; handledAt: string | null; matchedOrder: string | null; note: string | null };
export type BankTransferPage = { items: BankTransfer[]; page: number; size: number; total: number };
// Dòng thời gian một đơn (GET /api/admin/pro/orders/{code}/timeline): audit.<action>, funnel.<event>, mail.<kind>.
export type OrderTimelineEntry = { at: string; kind: string; detail: string | null };
// Lời mời có thể kèm Pro (proDays null = không hết hạn).
export type ProInvite = Invite & { pro?: boolean; proDays?: number | null };
// Mã giảm giá (admin): /api/admin/pro/vouchers. percentOff hoặc amountOffVnd; planCodes null = mọi gói; redemptions đếm đơn đã xác nhận.
export type AdminVoucher = { id: number; code: string; percentOff: number | null; amountOffVnd: number | null; planCodes: string[] | null; startsAt: string | null; endsAt: string | null; maxRedemptions: number | null; perUserLimit: number; active: boolean; createdAt: string; createdBy: { id: number; email: string; name?: string | null } | null; redemptions: number };
// Mã tặng Pro (admin, 08/12/2026): /api/admin/pro/gifts. slotsTaken = đang giữ chỗ + đã mở; paidAfter = người đã mở rồi trả
// phí sau đó (đơn xác nhận sau lúc mở).
export type AdminGiftCode = { id: number; code: string; days: number; maxRedemptions: number; validFrom: string | null; validUntil: string | null; unlockAfterCards: number; newMembersOnly: boolean; campaign: string | null; note: string | null; active: boolean; slotsTaken: number; slotsLeft: number; reserved: number; unlocked: number; expired: number; paidAfter: number; createdAt: string; createdBy: { id: number; email: string; name?: string | null } | null; tier?: "PRO" | "MAX" };
// Banner trên đầu trang (admin): /api/admin/banners. Mỗi đối tượng (audiences) chỉ một banner active trong cùng khoảng thời gian (API trả 409).
export type AdminBanner = { id: number; textVi: string; textEn: string; link: string | null; startsAt: string | null; endsAt: string | null; active: boolean; updatedAt?: string | null; audiences?: ("GUEST" | "FREE" | "PRO" | "MAX")[] };
