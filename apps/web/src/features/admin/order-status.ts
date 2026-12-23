// Nhãn trạng thái một đơn trên bảng Đơn hàng và ngăn chi tiết (08/12/2026). Phần thuần, có test (now là tham số).
// - Đơn bị thay lúc thanh toán (đổi gói / nhập mã, cancel_reason "replaced") không phải "Đã huỷ": nhãn riêng, màu nhạt.
// - Đơn huỷ thật (người mua / quản trị) giữ "Đã huỷ", lý do nằm trong title (rê chuột) và ngăn chi tiết.
// - Đơn chờ chuyển ghi giờ hết hạn, màu nhạt: tự hết hạn, không cần ai làm gì. Đã quá hạn (chưa quét) thì ghi Hết hạn.
import type { BankTransferReason, InboxSummary, IntentStage, OrderStatus, PaymentOrder } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import type { OrderTab } from "./admin-filters";
import { formatVnd } from "./pro-format";

export const REPLACED_REASON = "replaced";

const TEXT = {
  vi: {
    status: { PENDING: "Chờ chuyển", PAID_CLAIMED: "Báo đã chuyển", CONFIRMED: "Đã xác nhận", EXPIRED: "Hết hạn", CANCELLED: "Đã huỷ" } satisfies Record<OrderStatus, string>,
    replaced: "Đã thay (đổi gói/mã)",
    replacedHint: "Người mua đổi gói hoặc nhập mã giảm giá, đơn này được thay bằng đơn mới. Không cần xử lý.",
    pendingUntil: (at: string) => `Chưa trả · hết hạn ${at}`,
    pendingHint: "Chưa có tiền. Đơn tự hết hạn, không cần xử lý.",
    cancelReason: (reason: string) => `Lý do: ${reason}`,
  },
  en: {
    status: { PENDING: "Awaiting transfer", PAID_CLAIMED: "Marked as paid", CONFIRMED: "Confirmed", EXPIRED: "Expired", CANCELLED: "Cancelled" } satisfies Record<OrderStatus, string>,
    replaced: "Replaced (plan/code change)",
    replacedHint: "The buyer switched plan or applied a voucher, so a new order replaced this one. No action needed.",
    pendingUntil: (at: string) => `Unpaid · expires ${at}`,
    pendingHint: "No money yet. The order expires on its own; no action needed.",
    cancelReason: (reason: string) => `Reason: ${reason}`,
  },
} satisfies Record<Locale, unknown>;

export type OrderStatusView = { label: string; muted: boolean; hint?: string };

export const isReplaced = (order: Pick<PaymentOrder, "status" | "cancelReason">) => order.status === "CANCELLED" && order.cancelReason === REPLACED_REASON;

// "14:05 09/12" theo giờ Việt Nam (người quản trị ở VN, máy chụp màn / CI có thể ở UTC).
export function shortVnTime(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("hour")}:${part("minute")} ${part("day")}/${part("month")}`;
}

export function orderStatusView(order: Pick<PaymentOrder, "status" | "cancelReason" | "expiresAt">, locale: Locale, now = Date.now()): OrderStatusView {
  const t = TEXT[locale];
  if (isReplaced(order)) return { label: t.replaced, muted: true, hint: t.replacedHint };
  if (order.status === "CANCELLED") return { label: t.status.CANCELLED, muted: false, hint: order.cancelReason ? t.cancelReason(order.cancelReason) : undefined };
  if (order.status === "PENDING") {
    const end = Date.parse(order.expiresAt);
    if (Number.isFinite(end) && end <= now) return { label: t.status.EXPIRED, muted: true };
    return { label: Number.isFinite(end) ? t.pendingUntil(shortVnTime(order.expiresAt)) : t.status.PENDING, muted: true, hint: t.pendingHint };
  }
  return { label: t.status[order.status], muted: order.status === "EXPIRED" };
}

// Dòng tóm tắt trên bảng: chỉ đơn thật (đã trả kèm doanh thu, đang chờ còn hạn, báo đã chuyển) của ô tìm kiếm và khoảng ngày.
// "Đang chờ" chỉ đếm đơn người mua đã chép nội dung CK (11/12/2026); đơn mới mở trang / xem QR ghi riêng, nhạt (browsingNote).
export function ordersSummary(summary: Pick<InboxSummary, "paid" | "pending" | "claimed" | "revenueVnd">, locale: Locale, format: (value: number) => string = String): string {
  const revenue = summary.revenueVnd !== undefined ? ` (${formatVnd(summary.revenueVnd)})` : "";
  return locale === "vi" ? `Đã trả: ${format(summary.paid)}${revenue} · Đang chờ: ${format(summary.pending)} · Báo đã chuyển: ${format(summary.claimed)}` : `Paid: ${format(summary.paid)}${revenue} · Waiting: ${format(summary.pending)} · Marked as paid: ${format(summary.claimed)}`;
}

// "(+M đơn chỉ mở trang / xem QR)": đơn chờ chuyển mà người mua chưa chép nội dung CK (trang thanh toán tự tạo đơn khi mở),
// không tính vào "Đang chờ". Không có thì chuỗi rỗng.
export function browsingNote(summary: Pick<InboxSummary, "pendingBrowsing">, locale: Locale, format: (value: number) => string = String): string {
  const count = summary.pendingBrowsing ?? 0;
  if (count <= 0) return "";
  return locale === "vi" ? `(+${format(count)} đơn chỉ mở trang / xem QR)` : `(+${format(count)} order${count === 1 ? "" : "s"} only opened / saw the QR)`;
}

// "Nhắc tự động: 12 email · 3 đơn trả trong 24 giờ sau nhắc" (13/12/2026). API cũ hoặc chưa gửi lần nào: chuỗi rỗng.
export function reminderNote(summary: Pick<InboxSummary, "remindersSent" | "paidAfterReminder">, locale: Locale, format: (value: number) => string = String): string {
  const sent = summary.remindersSent ?? 0;
  if (sent <= 0) return "";
  const paid = summary.paidAfterReminder ?? 0;
  return locale === "vi" ? `Nhắc tự động: ${format(sent)} email · ${format(paid)} đơn trả trong 24 giờ sau nhắc` : `Automatic reminders: ${format(sent)} email${sent === 1 ? "" : "s"} · ${format(paid)} order${paid === 1 ? "" : "s"} paid within 24 hours after one`;
}

const STAGES = {
  vi: {
    label: { OPENED: "Chỉ mở trang", QR: "Đã xem QR", COPIED: "Đã sao chép nội dung CK", CLAIMED: "Báo đã chuyển" },
    noIntent: { OPENED: "Chỉ mở trang, chưa có ý định trả." },
  },
  en: {
    label: { OPENED: "Only opened the page", QR: "Saw the QR", COPIED: "Copied the transfer details", CLAIMED: "Marked as paid" },
    noIntent: { OPENED: "Only opened the page, no sign of paying yet." },
  },
} satisfies Record<Locale, { label: Record<IntentStage, string>; noIntent: Record<"OPENED", string> }>;

// Cột "Đã tới bước". Không có bước (bản API cũ) thì không ghi gì.
export const intentStageLabel = (stage: IntentStage | null | undefined, locale: Locale) => (stage ? STAGES[locale].label[stage] : "");

// Có ý định trả (đã chép nội dung CK hoặc báo đã chuyển): mới được "Nhắc đơn" và mới tính là "Đang chờ".
export const showsIntent = (stage: IntentStage | null | undefined) => stage === "COPIED" || stage === "CLAIMED";

// Nút "Nhắc đơn": bật khi chưa nhắc và người mua đã xem QR trở lên (chủ dự án, 15/12/2026; trước đó phải chép nội dung CK);
// chỉ mở trang thì tắt kèm lý do (title + dòng nhỏ).
export function nudgeState(order: Pick<PaymentOrder, "nudgedAt" | "intentStage">, locale: Locale): { enabled: boolean; reason?: string } {
  if (order.nudgedAt) return { enabled: false };
  if (order.intentStage && order.intentStage !== "OPENED") return { enabled: true };
  return { enabled: false, reason: STAGES[locale].noIntent.OPENED };
}

// Số trên tab: Cần xử lý = đơn báo đã chuyển + yêu cầu chờ duyệt + giao dịch chưa khớp; Đã trả; Đang chờ. Tất cả không đếm.
export function orderTabCounts(summary: InboxSummary | undefined): Partial<Record<OrderTab, number>> {
  if (!summary) return {};
  return { action: summary.claimed + (summary.requests ?? 0) + (summary.unmatched ?? 0), CONFIRMED: summary.paid, PENDING: summary.pending };
}

const TRANSFER_REASONS = {
  vi: { NO_CODE: "Không có mã đơn", UNKNOWN_CODE: "Mã đơn không tồn tại", AMOUNT: "Lệch số tiền", ALREADY_PAID: "Đơn đã trả rồi (trả lần hai)" },
  en: { NO_CODE: "No order code", UNKNOWN_CODE: "Unknown order code", AMOUNT: "Amount differs", ALREADY_PAID: "Order already paid (paid twice)" },
} satisfies Record<Locale, Record<BankTransferReason, string>>;

// Giao dịch đúng mã, đúng số tiền nhưng giá của đơn không còn áp dụng: API ghi lý do vào note (BankTransfer.java).
const HOLD_NOTES = {
  vi: {
    VOUCHER_USED: (voucher: string) => `Mã ${voucher} đã dùng ở đơn khác đã trả`,
    CREDIT_USED: (order: string) => `Tiền gói 7 ngày đã trừ ở đơn ${order}`,
    LATE: (days: string) => `Trả sau khi đơn hết hạn ${days} ngày`,
  },
  en: {
    VOUCHER_USED: (voucher: string) => `Code ${voucher} was used on another paid order`,
    CREDIT_USED: (order: string) => `The 7-day credit was used on order ${order}`,
    LATE: (days: string) => `Paid ${days} days after the order expired`,
  },
} satisfies Record<Locale, Record<string, (value: string) => string>>;

// Người này đã có khoá học: trả thừa một lần, cần hoàn tiền (API không cho ghép vào đơn).
const COURSE_OWNED: Record<Locale, string> = { vi: "Đã có khoá học này (trả lần hai, cần hoàn tiền)", en: "Already owns this course (paid twice, refund it)" };

export function transferReason(reason: BankTransferReason, locale: Locale, note?: string | null) {
  if (note === "COURSE_OWNED") return COURSE_OWNED[locale];
  const held = /^(VOUCHER_USED|CREDIT_USED|LATE):(.+)$/.exec(note ?? "");
  return held ? HOLD_NOTES[locale][held[1] as keyof (typeof HOLD_NOTES)["vi"]](held[2]) : TRANSFER_REASONS[locale][reason];
}

// Ghép giao dịch vào một đơn: chênh bao nhiêu (dương = trả thừa, âm = trả thiếu, 0 = khớp). Hộp xác nhận cảnh báo khi khác 0.
export const amountGap = (transferVnd: number, orderVnd: number) => transferVnd - orderVnd;

const TIMELINE = {
  vi: {
    "audit.pro.order.confirm": "Xác nhận đơn",
    "audit.pro.order.cancel": "Huỷ đơn",
    "audit.pro.order.nudge": "Nhắc đơn",
    "audit.pro.transfer.match": "Ghép giao dịch",
    "funnel.checkout_opened": "Mở trang thanh toán",
    "funnel.checkout_plan_selected": "Chọn gói",
    "funnel.checkout_qr_shown": "Thấy mã QR",
    "funnel.checkout_copied": "Chép thông tin",
    "funnel.checkout_left": "Rời trang",
    "funnel.checkout_exit_reason": "Trả lời vì sao rời trang",
    "funnel.checkout_fallback_shown": "Thấy gợi ý gói rẻ hơn",
    "funnel.checkout_fallback_clicked": "Đổi sang gói rẻ hơn",
    "funnel.checkout_max_steer_shown": "Thấy lời mời lên Pro Max",
    "funnel.checkout_max_steer_clicked": "Chọn lên Pro Max",
    "mail.pro_order_reminder": "Email nhắc thanh toán",
    "mail.pro_order_nudge": "Email nhắc đơn (quản trị gửi)",
    "mail.pro_payment_confirmed": "Email đã nhận tiền",
  },
  en: {
    "audit.pro.order.confirm": "Order confirmed",
    "audit.pro.order.cancel": "Order cancelled",
    "audit.pro.order.nudge": "Order nudged",
    "audit.pro.transfer.match": "Transfer matched",
    "funnel.checkout_opened": "Opened checkout",
    "funnel.checkout_plan_selected": "Picked a plan",
    "funnel.checkout_qr_shown": "Saw the QR",
    "funnel.checkout_copied": "Copied details",
    "funnel.checkout_left": "Left the page",
    "funnel.checkout_exit_reason": "Said why they left",
    "funnel.checkout_fallback_shown": "Saw a cheaper plan",
    "funnel.checkout_fallback_clicked": "Switched to the cheaper plan",
    "funnel.checkout_max_steer_shown": "Saw the Pro Max offer",
    "funnel.checkout_max_steer_clicked": "Chose Pro Max",
    "mail.pro_order_reminder": "Reminder email",
    "mail.pro_order_nudge": "Nudge email (sent by an admin)",
    "mail.pro_payment_confirmed": "Payment received email",
  },
} satisfies Record<Locale, Record<string, string>>;

// Nhãn một dòng thời gian; loại chưa biết thì hiện nguyên mã (audit.xxx) thay vì ẩn đi.
export function timelineLabel(kind: string, locale: Locale): string {
  return (TIMELINE[locale] as Record<string, string>)[kind] ?? kind;
}

// CSV của các dòng đơn đang xem (nút Xuất CSV): tách bằng dấu phẩy, bọc ngoặc kép khi cần, có BOM để Excel đọc đúng tiếng Việt.
export function ordersCsv(orders: readonly PaymentOrder[]): string {
  const header = ["code", "email", "name", "plan", "amount_vnd", "regular_vnd", "status", "cancel_reason", "voucher", "created_at", "confirmed_at", "provider_ref"];
  const cell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) || /^[=+\-@]/.test(text) ? `"${(/^[=+\-@]/.test(text) ? "'" : "") + text.replace(/"/g, '""')}"` : text;
  };
  const rows = orders.map((order) => [order.code, order.user.email, order.user.name ?? "", order.plan, order.amountVnd, order.regularPriceVnd ?? order.amountVnd, order.status, order.cancelReason ?? "", order.voucherCode ?? "", order.createdAt, order.confirmedAt ?? "", order.providerRef ?? ""].map(cell).join(","));
  return `﻿${[header.join(","), ...rows].join("\r\n")}\r\n`;
}
