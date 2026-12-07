// Trang Giới thiệu (07/12/2026, chủ dự án: "có màn nào quản lý mấy case này"): phần thuần, có test. Bộ lọc trong URL
// (?status=&q=&row=), URL của GET /api/admin/referrals/list, luật hạng chép từ ReferralAdminService để tắt nút vô dụng,
// mốc thời gian của ngăn chi tiết. Server vẫn là nơi quyết.
import { readEnum } from "@/lib/url-state";
import { has, rankOf, type Actor } from "./rbac";
import { PAGE_DEFAULTS, pagingQuery, readPaging, type Paging } from "./table-state";

type Params = { get(name: string): string | null };

// "review" = Cần xem: bị chặn, hoặc chờ quá 3 ngày (mặc định). Còn lại là trạng thái của lời mời.
export const REFERRAL_FILTERS = ["review", "all", "PENDING", "REWARDED", "BLOCKED", "EXPIRED"] as const;
export type ReferralFilter = (typeof REFERRAL_FILTERS)[number];
export const REFERRALS_DEFAULTS = { status: "review", ...PAGE_DEFAULTS };
export const WINDOW_DAYS = 14;

export type ReferralStatus = "PENDING" | "REWARDED" | "BLOCKED" | "EXPIRED";
export type ReferralParty = { id: number; email: string; name?: string | null; avatarUrl?: string | null; rank: number };
export type AdminReferral = {
  id: number;
  referrer: ReferralParty;
  friend: ReferralParty;
  status: ReferralStatus;
  reason?: string | null;
  createdAt: string;
  verifiedAt?: string | null;
  rewardedAt?: string | null;
  referrerDays: number;
  referredDays: number;
  approvedAt?: string | null;
  approvedBy?: string | null;
  evidence: { items: number; days: number; emailVerified: boolean; minItems: number; minDays: number };
};
export type ReferralPreview = { approvable: boolean; referredDays: number; referrerDays: number; limit?: string | null; capped: boolean };

export type ReferralsView = { status: ReferralFilter; query: string; paging: Paging };

export function readReferralsView(params: Params): ReferralsView {
  return { status: readEnum(params, "status", REFERRAL_FILTERS, "review"), query: params.get("q") ?? "", paging: readPaging(params) };
}

export function referralsPath(view: ReferralsView): string {
  const request = new URLSearchParams({ status: view.status.toUpperCase(), ...pagingQuery(view.paging) });
  if (view.query.trim()) request.set("q", view.query.trim());
  return `/admin/referrals/list?${request}`;
}

// Lý do đã biết (ReferralService, ReferralAdminService); lạ thì "other" và hiện nguyên mã.
export const REASONS = ["same_device", "same_email", "manual", "not_activated", "monthly_cap", "lifetime_cap", "referrer_not_eligible", "referrer_inactive"] as const;
export type ReasonKey = (typeof REASONS)[number] | "other";

export function reasonKey(reason: string | null | undefined): ReasonKey | null {
  if (!reason) return null;
  return (REASONS as readonly string[]).includes(reason) ? (reason as ReasonKey) : "other";
}

export const canApprove = (referral: AdminReferral) => referral.status === "BLOCKED" || referral.status === "EXPIRED";
export const canBlock = (referral: AdminReferral) => referral.status === "PENDING";

// Ai được bấm Duyệt / Chặn: quyền members.approve, không phải lời mời của chính mình, hai người đều xếp hạng dưới mình.
export type ActDenial = "permission" | "self" | "rank";
export function actDenial(actor: Actor, referral: AdminReferral): ActDenial | null {
  if (!has(actor, "members.approve")) return "permission";
  if (actor.id === referral.referrer.id || actor.id === referral.friend.id) return "self";
  const rank = rankOf(actor);
  if (referral.referrer.rank >= rank || referral.friend.rank >= rank) return "rank";
  return null;
}

export const evidenceMet = (evidence: AdminReferral["evidence"]) => evidence.items >= evidence.minItems && evidence.days >= evidence.minDays;

export type ReferralMoment = "created" | "verified" | "deadline" | "rewarded" | "approved";

// Mốc theo thứ tự thời gian; hạn 14 ngày chỉ khi còn chờ.
export function referralTimeline(referral: AdminReferral): { moment: ReferralMoment; at: string }[] {
  const deadline = new Date(Date.parse(referral.createdAt) + WINDOW_DAYS * 86_400_000).toISOString();
  const moments: { moment: ReferralMoment; at: string | null | undefined }[] = [
    { moment: "created", at: referral.createdAt },
    { moment: "verified", at: referral.verifiedAt },
    { moment: "deadline", at: referral.status === "PENDING" ? deadline : null },
    { moment: "rewarded", at: referral.approvedAt ? null : referral.rewardedAt },
    { moment: "approved", at: referral.approvedAt },
  ];
  return moments.filter((m): m is { moment: ReferralMoment; at: string } => Boolean(m.at)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

// Chờ quá 3 ngày (vào nhóm Cần xem).
export function isStale(referral: AdminReferral, now = Date.now()) {
  return referral.status === "PENDING" && now - Date.parse(referral.createdAt) > 3 * 86_400_000;
}

export function nameOf(party: ReferralParty) {
  return party.name || party.email;
}
