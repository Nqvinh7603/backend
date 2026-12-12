// Phần thuần của ngăn Chi tiết đơn (order-detail-sheet.tsx): đọc / ghi ?row=, tìm dòng đang mở, các mốc thời gian và
// khoản giảm của một đơn thanh toán. Chỉ trả về mục có giá trị để ngăn không hiện dòng trống.
import type { InboxItem, PaymentOrder } from "@/features/api/client";

type Params = { get(name: string): string | null };

export type RowRef = { kind: InboxItem["kind"]; id: number };

// ?row=order-<id> | request-<id>; thiếu hay lạ (gõ tay, link cũ) thì null.
export function readRowParam(params: Params): RowRef | null {
  const match = /^(order|request)-(\d{1,15})$/.exec(params.get("row") ?? "");
  if (!match) return null;
  const id = Number(match[2]);
  return id > 0 ? { kind: match[1] === "order" ? "ORDER" : "REQUEST", id } : null;
}

export function rowParam(item: InboxItem): string {
  return item.kind === "ORDER" ? `order-${item.order.id}` : `request-${item.request.id}`;
}

export function findRow(items: readonly InboxItem[] | undefined, ref: RowRef | null): InboxItem | undefined {
  if (!ref || !items) return undefined;
  return items.find((item) => item.kind === ref.kind && (item.kind === "ORDER" ? item.order.id : item.request.id) === ref.id);
}

export type OrderMoment = "created" | "claimed" | "confirmed" | "cancelled" | "expires";

// Các mốc theo thứ tự xảy ra. Hạn thanh toán chỉ có nghĩa khi đơn chưa xong (chờ chuyển, báo đã chuyển) hay đã hết hạn.
export function orderTimeline(order: PaymentOrder): { moment: OrderMoment; at: string }[] {
  const expires = order.status === "PENDING" || order.status === "PAID_CLAIMED" || order.status === "EXPIRED" ? order.expiresAt : null;
  const moments: [OrderMoment, string | null | undefined][] = [
    ["created", order.createdAt],
    ["claimed", order.claimedAt],
    ["confirmed", order.confirmedAt],
    ["cancelled", order.cancelledAt],
    ["expires", expires],
  ];
  return moments.filter((entry): entry is [OrderMoment, string] => Boolean(entry[1])).map(([moment, at]) => ({ moment, at }));
}

// Khoản giảm của đơn: mã giảm giá thắng ưu đãi (giống API); saved = giá gốc − số tiền, 0 khi API cũ không gửi giá gốc.
export function orderDiscount(order: PaymentOrder): { kind: "voucher"; code: string; saved: number } | { kind: "promo"; saved: number } | null {
  // Phần trừ Pro còn lại (đơn Max) không phải giảm giá: hiện riêng ở dòng "Trừ Pro còn lại".
  const beforeCredit = order.amountVnd + (order.creditVnd ?? 0);
  const saved = order.regularPriceVnd && order.regularPriceVnd > beforeCredit ? order.regularPriceVnd - beforeCredit : 0;
  if (order.voucherCode) return { kind: "voucher", code: order.voucherCode, saved };
  if (order.promo) return { kind: "promo", saved };
  return null;
}
