// Phần thuần của bảng Mã tặng Pro: kiểm form tạo mã đúng luật của API (API kiểm lại), trạng thái hiển thị và tỉ lệ chuyển đổi.
import type { AdminGiftCode } from "@/features/api/client";
import { dayEnd, dayStart } from "./voucher-form";

// tier MAX: mã tặng ngày Pro Max (chạy trên Pro, Pro còn lại được giữ). Thiếu = PRO như trước.
export type GiftDraft = { code: string; days: string; maxRedemptions: string; unlockAfterCards: string; validFrom: string; validUntil: string; newMembersOnly: boolean; campaign: string; note: string; tier?: "PRO" | "MAX" };
export type GiftBody = { code: string; days: number; maxRedemptions: number; unlockAfterCards: number; newMembersOnly: boolean; validFrom?: string; validUntil?: string; campaign?: string; note?: string; tier?: "MAX" };
export type GiftDraftError = "code" | "days" | "max" | "unlock" | "window";

export const EMPTY_GIFT: GiftDraft = { code: "", days: "30", maxRedemptions: "", unlockAfterCards: "5", validFrom: "", validUntil: "", newMembersOnly: true, campaign: "", note: "" };

const toInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : Number.NaN);

export function giftBody(draft: GiftDraft): { body: GiftBody } | { error: GiftDraftError } {
  const code = draft.code.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{4,20}$/.test(code)) return { error: "code" };
  const days = toInt(draft.days);
  if (!(days >= 1 && days <= 366)) return { error: "days" };
  const max = toInt(draft.maxRedemptions);
  if (!(max >= 1 && max <= 100_000)) return { error: "max" };
  const unlock = toInt(draft.unlockAfterCards);
  if (!(unlock >= 0 && unlock <= 200)) return { error: "unlock" };
  if (draft.validFrom && draft.validUntil && draft.validUntil < draft.validFrom) return { error: "window" };
  return {
    body: {
      code,
      days,
      maxRedemptions: max,
      unlockAfterCards: unlock,
      newMembersOnly: draft.newMembersOnly,
      ...(draft.validFrom ? { validFrom: dayStart(draft.validFrom) } : {}),
      ...(draft.validUntil ? { validUntil: dayEnd(draft.validUntil) } : {}),
      ...(draft.campaign.trim() ? { campaign: draft.campaign.trim() } : {}),
      ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
      ...(draft.tier === "MAX" ? { tier: "MAX" as const } : {}),
    },
  };
}

export type GiftState = "active" | "scheduled" | "expired" | "full" | "off";

export function giftState(gift: Pick<AdminGiftCode, "active" | "validFrom" | "validUntil" | "slotsLeft">, now = Date.now()): GiftState {
  if (!gift.active) return "off";
  if (gift.validUntil && Date.parse(gift.validUntil) < now) return "expired";
  if (gift.slotsLeft <= 0) return "full";
  if (gift.validFrom && Date.parse(gift.validFrom) > now) return "scheduled";
  return "active";
}

// Phần trăm (làm tròn) người đã mở rồi trả phí; chưa ai mở thì null.
export function paidRate(gift: Pick<AdminGiftCode, "unlocked" | "paidAfter">) {
  return gift.unlocked > 0 ? Math.round((gift.paidAfter / gift.unlocked) * 100) : null;
}

// Link chia sẻ cho bài đăng: /me/pro/?gift=MÃ (khách được đưa qua đăng ký rồi quay lại đúng link).
export function giftLink(origin: string, code: string, locale: "vi" | "en") {
  return `${origin}${locale === "en" ? "/en" : ""}/me/pro/?gift=${encodeURIComponent(code)}`;
}
