import type { PaymentOrder } from "@/features/api/client";

// Xác nhận đơn bằng tay (08/12/2026): quản trị phải gõ mã giao dịch / mã tham chiếu thấy trong tài khoản ngân hàng.
// API lưu thành provider_ref = "manual:<mã>" và ghi nhật ký; thiếu hay trống là 400. Cùng giới hạn với API: 4–100 ký tự
// sau khi bỏ khoảng trắng hai đầu.
export const BANK_REF_MIN = 4;
export const BANK_REF_MAX = 100;

export const normalizeBankRef = (value: string) => value.trim();

export function isBankRefValid(value: string) {
  const ref = normalizeBankRef(value);
  return ref.length >= BANK_REF_MIN && ref.length <= BANK_REF_MAX;
}

// Nút Xác nhận trong hộp chỉ bật khi mã hợp lệ và không đang gửi.
export const canSubmitConfirm = (bankRef: string, isBusy: boolean) => !isBusy && isBankRefValid(bankRef);

// Đơn còn mở mà SePay chưa ghi nhận giao dịch nào (chưa có provider_ref): bảng và ngăn chi tiết ghi "SePay: chưa có tiền".
export const lacksBankFeed = (order: Pick<PaymentOrder, "status" | "providerRef">) => (order.status === "PENDING" || order.status === "PAID_CLAIMED") && !order.providerRef;
