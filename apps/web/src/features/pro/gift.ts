// Phần thuần của ô "Có mã tặng Pro?" ở /me/pro (08/12/2026): đọc mã từ ?gift=, chuẩn hoá mã gõ tay, đổi mã lỗi của API
// thành khoá câu chữ, và tính thanh tiến độ của mã đang giữ chỗ. API kiểm lại mọi thứ.

// Một lần đổi mã của thành viên (GET/POST /api/pro/gift). needed = số câu/bài phải làm, learned = số đã làm: chỉ đếm việc
// server tự ghi sau lúc nhập mã (đọc câu hỏi, mở đáp án Pro, chạy code xong, thử thách hôm nay, review PR), không đếm tiến
// độ trình duyệt gửi lên; mỗi câu, mỗi bài một lần.
export type GiftRedemption = {
  code: string;
  campaign?: string | null;
  days: number;
  status: "reserved" | "unlocked" | "expired";
  needed: number;
  learned: number;
  redeemedAt: string;
  holdUntil: string;
  unlockedAt?: string | null;
  proUntil?: string | null;
  // expired vì mã chỉ dành cho người chưa có Pro mà thành viên đã nhận Pro từ quà khác (22/12/2026). API cũ không có.
  closedEarly?: boolean;
};

export type GiftError = "notFound" | "expired" | "usedUp" | "alreadyUsed" | "membersOnly" | "holdExpired" | "rateLimited" | "unknown";

export const GIFT_CODE_MAX = 20;

// Bỏ khoảng trắng, viết hoa, chỉ giữ A–Z và 0–9 (mã dán từ bài đăng hay dính dấu cách, dấu chấm cuối câu).
export function normalizeGiftCode(raw: string | null | undefined) {
  return (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, GIFT_CODE_MAX);
}

export function isGiftCode(code: string) {
  return /^[A-Z0-9]{4,20}$/.test(code);
}

// ?gift=THREADS20 trong URL (link trong bài đăng): mã đã chuẩn hoá, hoặc "" khi không có.
export function giftFromSearch(search: string) {
  return normalizeGiftCode(new URLSearchParams(search).get("gift"));
}

const ERRORS: Record<string, GiftError> = {
  gift_not_found: "notFound",
  gift_expired: "expired",
  gift_used_up: "usedUp",
  gift_already_used: "alreadyUsed",
  gift_new_members_only: "membersOnly",
  gift_hold_expired: "holdExpired",
  rate_limited: "rateLimited",
};

// Mã lỗi ổn định của API (ProblemDetail.error) → khoá câu chữ.
export function giftError(code: string | undefined): GiftError {
  return (code && ERRORS[code]) || "unknown";
}

// Còn bao nhiêu câu nữa và phần trăm thanh tiến độ (0–100) của một mã đang giữ chỗ.
export function giftProgress(gift: Pick<GiftRedemption, "needed" | "learned">) {
  const needed = Math.max(0, gift.needed);
  const learned = Math.min(Math.max(0, gift.learned), needed);
  return { left: needed - learned, percent: needed === 0 ? 100 : Math.round((learned / needed) * 100) };
}

// Thẻ "đã mở" ở /me/pro chỉ hiện trong 7 ngày sau khi mở.
export function isFreshUnlock(gift: Pick<GiftRedemption, "status" | "unlockedAt" | "redeemedAt">, now: number) {
  return gift.status === "unlocked" && now - Date.parse(gift.unlockedAt ?? gift.redeemedAt) < 7 * 86_400_000;
}
