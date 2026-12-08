// Nhãn trạng thái một đơn trên bảng Đơn hàng và ngăn chi tiết (08/12/2026). Phần thuần, có test (now là tham số).
// - Đơn bị thay lúc thanh toán (đổi gói / nhập mã, cancel_reason "replaced") không phải "Đã huỷ": nhãn riêng, màu nhạt.
// - Đơn huỷ thật (người mua / quản trị) giữ "Đã huỷ", lý do nằm trong title (rê chuột) và ngăn chi tiết.
// - Đơn chờ chuyển ghi giờ hết hạn, màu nhạt: tự hết hạn, không cần ai làm gì. Đã quá hạn (chưa quét) thì ghi Hết hạn.
import type { OrderStatus, PaymentOrder } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";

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

// Dòng tóm tắt trên bảng: chỉ đơn thật (đã trả, đang chờ còn hạn, báo đã chuyển) của ô tìm kiếm.
export function ordersSummary(summary: { paid: number; pending: number; claimed: number }, locale: Locale, format: (value: number) => string = String): string {
  return locale === "vi" ? `Đã trả: ${format(summary.paid)} · Đang chờ: ${format(summary.pending)} · Báo đã chuyển: ${format(summary.claimed)}` : `Paid: ${format(summary.paid)} · Waiting: ${format(summary.pending)} · Marked as paid: ${format(summary.claimed)}`;
}
