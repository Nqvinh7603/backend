// Màn Email (07/12/2026, chủ dự án: "dễ dùng và xịn xò"): phần thuần, có test. Kiểu dữ liệu của GET /api/admin/email và
// /api/admin/email/log, mức cảnh báo của thanh hạn mức, bộ lọc + trang của nhật ký trong URL (?type=&status=&page=&size=&row=).
// Server (AdminEmailService) là nơi đếm và quyết; đây chỉ trình bày.
import { readEnum } from "@/lib/url-state";
import { readPageSize, readTablePage, type PageSize } from "./table-state";

type Params = { get(name: string): string | null };

export const AUTOMATION_KEYS = ["welcome", "review_reminder", "reengage", "starter_plan", "weekly_digest", "pro_expiring", "pro_expiry_offer", "order_reminder", "contribution_accepted", "bug_report", "campaigns", "pro", "account_deleted", "conduct", "auth"] as const;
export type AutomationKey = (typeof AUTOMATION_KEYS)[number];
export type AutomationMode = "TOGGLEABLE" | "MANUAL" | "REQUIRED";

export type MailUsage = { transactional: number; marketing: number };
export type MailQuota = { today: MailUsage; month: MailUsage; dailyLimit: number; monthlyLimit: number; bulkUsed: number; bulkCap: number; pending: number };
export type MailAutomation = { key: AutomationKey; mode: AutomationMode; enabled: boolean; marketing: boolean; kinds: string[]; sentToday: number; sent7d: number; failed7d: number; lastSentAt?: string | null };
export type SourceCount = { source: string; count: number };
// active, consentRate, sources7d, sources30d: từ 13/12/2026 (API cũ không có, nên tuỳ chọn).
export type MailAudience = { consented: number; optedOut: number; newThisWeek: number; active?: number; consentRate?: number; sources: SourceCount[]; sources7d?: SourceCount[]; sources30d?: SourceCount[]; weekly: { weekStart: string; count: number }[] };

// Nguồn đồng ý theo khoảng: 7 ngày, 30 ngày hay toàn bộ (người còn đang đồng ý).
export const SOURCE_PERIODS = ["7d", "30d", "all"] as const;
export type SourcePeriod = (typeof SOURCE_PERIODS)[number];
export function audienceSources(audience: MailAudience, period: SourcePeriod): SourceCount[] {
  if (period === "7d") return audience.sources7d ?? [];
  if (period === "30d") return audience.sources30d ?? [];
  return audience.sources;
}

// Tỉ lệ đồng ý (đồng ý / thành viên đang hoạt động) dạng "3,4%": một chữ số thập phân, null khi API cũ chưa trả.
export function consentRateLabel(audience: MailAudience, locale: string): string | null {
  if (audience.consentRate === undefined || audience.active === undefined) return null;
  return new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(audience.consentRate);
}
export type EmailOverview = { quota: MailQuota; automations: MailAutomation[]; audience: MailAudience };
export type MailStatus = "SENT" | "FAILED" | "PENDING";
export type MailLogEntry = { id: number; kind: string; recipient: string; subject: string; status: MailStatus; attempts: number; createdAt: string; sentAt?: string | null; nextAttemptAt?: string | null; error?: string | null; campaignId?: number | null };
export type MailLogPage = { items: MailLogEntry[]; total: number };
export type MailPreview = { subject: string; html: string; text: string };

export const usageTotal = (usage: MailUsage) => usage.transactional + usage.marketing;

// Mức của một thanh: từ 80% là "warn" (hổ phách), chạm hoặc vượt giới hạn là "full" (đỏ).
export type UsageLevel = "ok" | "warn" | "full";
export function usageLevel(used: number, limit: number): UsageLevel {
  if (limit <= 0) return "full";
  if (used >= limit) return "full";
  return used / limit >= 0.8 ? "warn" : "ok";
}

// Phần trăm bề rộng (0–100) cho một đoạn của thanh; quá giới hạn thì kẹp ở 100.
export function share(part: number, limit: number) {
  if (limit <= 0) return 0;
  return Math.min(100, Math.max(0, (part / limit) * 100));
}

// Cột của biểu đồ 8 tuần: chiều cao theo cột cao nhất (0–100), tuần không có ai vẫn cao 0.
export function barHeights(counts: number[]) {
  const max = Math.max(0, ...counts);
  return counts.map((count) => (max === 0 ? 0 : Math.round((count / max) * 100)));
}

// Loại email trong nhật ký: khoá tự động hoá, hoặc "test" (gửi thử của quản trị). Khớp MailAutomation ở API.
export const KIND_TYPES: Record<string, AutomationKey | "test"> = {
  welcome: "welcome",
  review_reminder: "review_reminder",
  reengage: "reengage",
  starter_plan: "starter_plan",
  contribution_accepted: "contribution_accepted",
  bug_report_admin: "bug_report",
  new_post: "campaigns",
  offer: "campaigns",
  announcement: "campaigns",
  weekly_digest: "weekly_digest",
  pro_approved: "pro",
  pro_payment_confirmed: "pro",
  pro_expiring: "pro_expiring",
  pro_expiry_offer: "pro_expiry_offer",
  pro_order_reminder: "order_reminder",
  pro_order_nudge: "pro",
  pro_rejected: "pro",
  pro_revoked: "pro",
  referral_rewarded: "pro",
  pro_request_admin: "pro",
  pro_payment_claimed: "pro",
  pro_digest: "pro",
  account_deleted: "account_deleted",
  conduct_reminder: "conduct",
  conduct_warning: "conduct",
  conduct_locked: "conduct",
  verify_email: "auth",
  reset_password: "auth",
  invite: "auth",
  admin_test: "test",
};

export const typeOfKind = (kind: string): AutomationKey | "test" | null => KIND_TYPES[kind] ?? null;

export const LOG_TYPES = ["all", ...AUTOMATION_KEYS, "test"] as const;
export type LogType = (typeof LOG_TYPES)[number];
export const LOG_STATUSES = ["all", "SENT", "PENDING", "FAILED"] as const;
export type LogStatus = (typeof LOG_STATUSES)[number];
export const LOG_PAGE_SIZE = 50;
export const LOG_DEFAULTS = { type: "all", status: "all", page: "1" };

export type LogView = { type: LogType; status: LogStatus; size: PageSize; page: number };

export function readLogView(params: Params): LogView {
  const size = readPageSize(params, LOG_PAGE_SIZE);
  return { type: readEnum(params, "type", LOG_TYPES, "all"), status: readEnum(params, "status", LOG_STATUSES, "all"), size, page: readTablePage(params, size) };
}

// Query của GET /api/admin/email/log: offset theo trang như bảng Người dùng; "Tất cả" = một lô 1000 dòng (trần của API).
export function logRequest(view: LogView): URLSearchParams {
  const request = new URLSearchParams();
  if (view.type !== "all") request.set("type", view.type);
  if (view.status !== "all") request.set("status", view.status);
  const size = view.size === "all" ? 1000 : view.size;
  request.set("size", String(size));
  if (view.size !== "all") request.set("offset", String((view.page - 1) * size));
  return request;
}

// --- Chiến dịch: ?type=&status=&page=&size=&row= (row = id, "new" = tạo mới). Kiểu khớp MailCampaign ở API.

export const CAMPAIGN_TYPES = ["POST", "OFFER", "ANNOUNCEMENT"] as const;
export type CampaignType = (typeof CAMPAIGN_TYPES)[number];
export const CAMPAIGN_STATUSES = ["DRAFT", "SCHEDULED", "SENDING", "SENT", "CANCELLED"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export type CampaignCopy = { subject?: string | null; body?: string | null; ctaLabel?: string | null };
export type PostPayload = { slug: string; coverPath?: string | null; coverDarkPath?: string | null; copies: Partial<Record<"vi" | "en", { title: string; description?: string | null; path: string }>> };
export type CampaignContent = { copies: Partial<Record<"vi" | "en", CampaignCopy>>; ctaPath?: string | null; post?: PostPayload | null };
export type CampaignPlan = "ALL" | "FREE" | "PRO";
export type CampaignAudience = { plan: CampaignPlan; triedPro: boolean; signedUpWithinDays?: number | null; unpaidOrder?: boolean };
export type MailCampaign = {
  id: number;
  type: CampaignType;
  status: CampaignStatus;
  name?: string | null;
  title?: string | null;
  content: CampaignContent;
  audience: CampaignAudience;
  createdByEmail?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  scheduledAt?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  cancelledAt?: string | null;
  recipients: number;
  pending: number;
  sent: number;
  failed: number;
  note?: string | null;
  postSlug?: string | null;
};
export type CampaignPage = { items: MailCampaign[]; total: number };
export type CampaignResults = { clicks: number; signups: number; unsubscribes: number; paidOrders: number; failures: { error: string; count: number }[] };
export type AudienceCount = { recipients: number; overCap: number };
export type RunningOffer = { key: string; code?: string | null; planCode: string; months: number; days?: number; lifetime: boolean; priceVnd: number; regularVnd: number; endsAt?: string | null; daysLeft?: number | null };

export const CAMPAIGN_FILTER_TYPES = ["all", ...CAMPAIGN_TYPES] as const;
export const CAMPAIGN_FILTER_STATUSES = ["all", ...CAMPAIGN_STATUSES] as const;
export const CAMPAIGN_PAGE_SIZE = 25;
export const CAMPAIGN_DEFAULTS = { type: "all", status: "all", page: "1" };
export type CampaignsView = { type: (typeof CAMPAIGN_FILTER_TYPES)[number]; status: (typeof CAMPAIGN_FILTER_STATUSES)[number]; size: PageSize; page: number };

export function readCampaignsView(params: Params): CampaignsView {
  const size = readPageSize(params, CAMPAIGN_PAGE_SIZE);
  return { type: readEnum(params, "type", CAMPAIGN_FILTER_TYPES, "all"), status: readEnum(params, "status", CAMPAIGN_FILTER_STATUSES, "all"), size, page: readTablePage(params, size) };
}

export function campaignsRequest(view: CampaignsView): string {
  const request = new URLSearchParams();
  if (view.type !== "all") request.set("type", view.type);
  if (view.status !== "all") request.set("status", view.status);
  const size = view.size === "all" ? 1000 : view.size;
  request.set("size", String(size));
  if (view.size !== "all") request.set("offset", String((view.page - 1) * size));
  return `/admin/email/campaigns?${request}`;
}

export const isEditable = (status: CampaignStatus) => status === "DRAFT" || status === "SCHEDULED";
export const isCancellable = (status: CampaignStatus) => status === "DRAFT" || status === "SCHEDULED" || status === "SENDING";

// Tiến độ của chiến dịch đang gửi: đã xong (gửi + lỗi) trên tổng người nhận, 0–100.
export function progressOf(campaign: Pick<MailCampaign, "recipients" | "sent" | "failed">) {
  if (campaign.recipients <= 0) return 0;
  return Math.min(100, Math.round(((campaign.sent + campaign.failed) / campaign.recipients) * 100));
}

// Ô hẹn giờ (datetime-local, hiểu là giờ Việt Nam UTC+7) ↔ ISO. Không phụ thuộc múi giờ của máy quản trị.
export function vnLocalToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+07:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isoToVnLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(Date.parse(iso) + 7 * 3_600_000);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 16);
}

// Ưu đãi không bao giờ tới người đang Pro (API cũng ép như vậy).
export function audienceForType(type: CampaignType, audience: CampaignAudience): CampaignAudience {
  return type === "OFFER" ? { ...audience, plan: "FREE" } : audience;
}
