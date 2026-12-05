// Phần thuần của tab Mã giảm giá: kiểm form tạo mã đúng luật của API (API kiểm lại) và câu mô tả mức giảm.
import type { AdminVoucher } from "@/features/api/client";

export type VoucherDraft = { code: string; kind: "percent" | "amount"; value: string; planCodes: string[]; startsAt: string; endsAt: string; maxRedemptions: string };
export type VoucherBody = { code: string; percentOff?: number; amountOffVnd?: number; planCodes?: string[]; startsAt?: string; endsAt?: string; maxRedemptions?: number; perUserLimit: number };
export type DraftError = "code" | "percent" | "amount" | "window" | "max";

const toInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : Number.NaN);

// Ngày "YYYY-MM-DD" của ô date → đầu ngày (bắt đầu) hoặc cuối ngày (kết thúc) giờ Việt Nam, ISO.
export function dayStart(day: string) {
  return `${day}T00:00:00+07:00`;
}
export function dayEnd(day: string) {
  return `${day}T23:59:59+07:00`;
}

export function voucherBody(draft: VoucherDraft): { body: VoucherBody } | { error: DraftError } {
  const code = draft.code.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{4,16}$/.test(code)) return { error: "code" };
  const value = toInt(draft.value);
  if (draft.kind === "percent" && !(value >= 5 && value <= 90)) return { error: "percent" };
  if (draft.kind === "amount" && !(value >= 1000)) return { error: "amount" };
  if (draft.startsAt && draft.endsAt && draft.endsAt < draft.startsAt) return { error: "window" };
  const max = draft.maxRedemptions.trim() ? toInt(draft.maxRedemptions) : undefined;
  if (max !== undefined && !(max >= 1)) return { error: "max" };
  return {
    body: {
      code,
      ...(draft.kind === "percent" ? { percentOff: value } : { amountOffVnd: value }),
      ...(draft.planCodes.length ? { planCodes: draft.planCodes } : {}),
      ...(draft.startsAt ? { startsAt: dayStart(draft.startsAt) } : {}),
      ...(draft.endsAt ? { endsAt: dayEnd(draft.endsAt) } : {}),
      ...(max !== undefined ? { maxRedemptions: max } : {}),
      perUserLimit: 1,
    },
  };
}

export type VoucherState = "active" | "scheduled" | "expired" | "usedUp" | "off";

// Trạng thái hiển thị của một mã lúc `now`.
export function voucherState(voucher: Pick<AdminVoucher, "active" | "startsAt" | "endsAt" | "maxRedemptions" | "redemptions">, now = Date.now()): VoucherState {
  if (!voucher.active) return "off";
  if (voucher.endsAt && Date.parse(voucher.endsAt) < now) return "expired";
  if (voucher.maxRedemptions != null && voucher.redemptions >= voucher.maxRedemptions) return "usedUp";
  if (voucher.startsAt && Date.parse(voucher.startsAt) > now) return "scheduled";
  return "active";
}
