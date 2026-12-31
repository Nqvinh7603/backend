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
    toCart: "Xem lại đơn và đặt hàng",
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
      detail: "Xem đơn",
      detailTitle: (code: string) => `Đơn hàng ${code}`,
      receiptRows: { code: "Mã đơn", status: "Trạng thái", orderedAt: "Đặt lúc", plan: "Hàng hoá, dịch vụ", quantity: "Số lượng", term: "Thời hạn sử dụng", delivery: "Cách giao hàng", deliveryTime: "Thời gian giao hàng", promo: "Khuyến mãi", regular: "Đơn giá", discount: "Giảm giá", tax: "Thuế", shipping: "Phí giao hàng", other: "Chi phí khác", total: "Tổng cộng", payment: "Cách thanh toán", paidAt: "Thanh toán lúc" },
      values: { delivery: "Trực tuyến, mở trong tài khoản đã mua", deliveryTime: "Khoảng 1 phút sau khi tiền về", none: "Không có", promo: "Giá ưu đãi", voucher: (code: string) => `Mã ${code}`, credit: "Trừ phần gói đã trả", tax: "Đã gồm trong giá", payment: "Chuyển khoản bằng mã VietQR", forever: "Dùng mãi, mua một lần", days: (n: number) => `${n} ngày`, months: (n: number) => `${n} tháng` },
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
    toCart: "Review and order",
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
      detail: "View order",
      detailTitle: (code: string) => `Order ${code}`,
      receiptRows: { code: "Order code", status: "Status", orderedAt: "Ordered at", plan: "Goods and services", quantity: "Quantity", term: "Duration", delivery: "Delivery method", deliveryTime: "Delivery time", promo: "Discount applied", regular: "Unit price", discount: "Discount", tax: "Tax", shipping: "Delivery fee", other: "Other costs", total: "Total", payment: "Payment method", paidAt: "Paid at" },
      values: { delivery: "Online, opens in the account that bought it", deliveryTime: "About 1 minute after the money arrives", none: "None", promo: "Offer price", voucher: (code: string) => `Code ${code}`, credit: "Credit from a plan already paid", tax: "Included in the price", payment: "Bank transfer by VietQR", forever: "Yours for good, one payment", days: (n: number) => `${n} days`, months: (n: number) => (n === 1 ? "1 month" : `${n} months`) },
      print: "Print receipt",
      close: "Close",
    },
  },
} satisfies Record<Locale, unknown>;

export type OrderStrings = (typeof strings)["vi"];

export function orderStrings(locale: Locale): OrderStrings {
  return strings[locale];
}
