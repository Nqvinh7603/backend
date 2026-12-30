import type { Locale } from "@/lib/i18n";

// Chữ phần thêm của trang thanh toán (09/12/2026): lưu ảnh QR cho người mua trên điện thoại, dòng hạn Pro sau khi mua,
// nút thử lại khi mất mạng, và Lịch sử đơn trên /me/pro.
const strings = {
  vi: {
    saveQr: "Lưu ảnh QR",
    saveQrFailed: "Chưa lưu được ảnh, hãy chụp màn hình mã QR.",
    mobileStepsTitle: "Đang dùng điện thoại?",
    mobileSteps: ["Lưu ảnh QR hoặc chụp màn hình", "Mở app ngân hàng", "Quét mã, chọn ảnh từ thư viện"],
    extend: (current: string, next: string) => `Pro hiện tới ${current} → sau khi mua tới ${next}`,
    firstUntil: (next: string) => `Sau khi mua, Pro dùng tới hết ${next}`,
    loadFailed: "Chưa tải được trang thanh toán. Kiểm tra mạng rồi thử lại.",
    retry: "Thử lại",
    createQr: "Thanh toán bằng mã QR",
    history: {
      title: "Lịch sử đơn",
      pageTitle: "Lịch sử mua hàng",
      pageLead: "Gói, sổ tay và khoá học bạn đã mua hoặc đang chờ chuyển khoản.",
      seePlans: "Xem các gói",
      empty: "Bạn chưa có đơn nào.",
      loadFailed: "Chưa tải được lịch sử đơn.",
      columns: { code: "Mã", plan: "Gói", amount: "Số tiền", status: "Trạng thái", date: "Ngày" },
      status: { PENDING: "Chờ chuyển khoản", PAID_CLAIMED: "Đang xác nhận", CONFIRMED: "Đã thanh toán", EXPIRED: "Hết hạn", CANCELLED: "Đã huỷ" },
      payNow: "Thanh toán tiếp",
      receipt: "Biên nhận",
      receiptTitle: (code: string) => `Biên nhận đơn ${code}`,
      receiptRows: { code: "Mã đơn", plan: "Gói", regular: "Giá gốc", discount: "Giảm", paid: "Đã trả", paidAt: "Thanh toán lúc", voucher: "Mã giảm giá" },
      print: "In biên nhận",
      close: "Đóng",
    },
  },
  en: {
    saveQr: "Save QR image",
    saveQrFailed: "Could not save the image; take a screenshot of the QR instead.",
    mobileStepsTitle: "On your phone?",
    mobileSteps: ["Save the QR image or take a screenshot", "Open your banking app", "Scan, then pick the image from your gallery"],
    extend: (current: string, next: string) => `Pro now runs until ${current} → after this purchase until ${next}`,
    firstUntil: (next: string) => `After this purchase, Pro runs until ${next}`,
    loadFailed: "Could not load checkout. Check your connection and try again.",
    retry: "Try again",
    createQr: "Pay by QR code",
    history: {
      title: "Order history",
      pageTitle: "Purchase history",
      pageLead: "Plans, notebooks and courses you bought, or that still wait for your transfer.",
      seePlans: "See the plans",
      empty: "You have no orders yet.",
      loadFailed: "Could not load your orders.",
      columns: { code: "Code", plan: "Plan", amount: "Amount", status: "Status", date: "Date" },
      status: { PENDING: "Awaiting transfer", PAID_CLAIMED: "Being confirmed", CONFIRMED: "Paid", EXPIRED: "Expired", CANCELLED: "Cancelled" },
      payNow: "Continue payment",
      receipt: "Receipt",
      receiptTitle: (code: string) => `Receipt for order ${code}`,
      receiptRows: { code: "Order code", plan: "Plan", regular: "List price", discount: "Discount", paid: "Paid", paidAt: "Paid at", voucher: "Voucher" },
      print: "Print receipt",
      close: "Close",
    },
  },
} satisfies Record<Locale, unknown>;

export type OrderStrings = (typeof strings)["vi"];

export function orderStrings(locale: Locale): OrderStrings {
  return strings[locale];
}
