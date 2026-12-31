import type { Locale } from "@/lib/i18n";
import { formatVnd, type CourseOffer, type ProOrder } from "./types";

// Khoá học ở trang thanh toán (23/12/2026): mua một lần, giữ mãi, không phải gói Pro. Chữ của trang vốn nói "Pro tự mở…", nên đơn
// khoá học dùng bộ chữ riêng ở đây. Phần thuần.
// Mọi gói Max đã gồm mọi khoá học trả phí trong lúc gói còn hạn (course.included_plans của API, V104; course-offer.test.ts so lại).
// Trước 31/12/2026 chỉ Max 3 và 12 tháng có khoá học.
export const COURSE_PLANS: readonly string[] = ["MAX_1M", "MAX_3M", "MAX_12M"];
export const includesCourse = (plan: { code: string }) => COURSE_PLANS.includes(plan.code);
export const courseIncludedLine = (locale: Locale) => (locale === "vi" ? "Gồm mọi khoá học thực chiến" : "Includes every hands-on course");

const vi = {
  title: "Thanh toán khoá học",
  lead: "Quét mã QR bằng app ngân hàng hoặc MoMo. Tiền về là khoá học mở ngay.",
  payTitle: "Quét mã và chuyển khoản",
  otherPlans: "Hoặc chọn gói khác",
  group: "Khoá học",
  includes: "Mua một lần, giữ mãi. Không gồm Pro.",
  noVoucher: "Giá cố định, không áp mã giảm giá.",
  regular: (price: string) => `Giá thường ${price}`,
  kept: "Mua một lần, giữ mãi.",
  owned: "Bạn đã có khoá học này, không cần mua thêm.",
  paidTitle: "Khoá học đã mở",
  paidBody: "Đã nhận tiền, cảm ơn bạn. Khoá học là của bạn, gồm cả chương thêm sau này.",
  paidCta: "Vào khoá học",
  facts: { auto: "Khoá học tự mở sau khoảng 10 giây khi tiền về.", manual: "Khoá học mở khi xác nhận đã nhận tiền.", mail: "Email xác nhận gửi ngay khi khoá học mở." },
  checkout: {
    expired: "Mã này đã hết hạn. Nếu bạn đã chuyển khoản, khoá học vẫn mở khi tiền về.",
    autoNote: "Khoá học tự mở khi tiền về, thường sau khoảng 10 giây.",
    manualNote: "Khoá học mở khi chủ site xác nhận, bạn nhận email báo.",
    claimedAuto: "Đã ghi nhận. Đang chờ tiền về: cứ để trang này mở, khoá học tự mở khi ngân hàng báo có (thường dưới 1 phút).",
    claimed: "Đã báo chuyển khoản. Khoá học sẽ mở ngay khi chủ site xác nhận, bạn sẽ nhận email.",
    claimAsk: (amount: string, memo: string) => `Bạn đã chuyển xong ${amount} với nội dung ${memo} trong app ngân hàng chưa? Tiền về là khoá học tự mở trong khoảng 1 phút, thường không cần bấm nút này.`,
  },
};

const en: typeof vi = {
  title: "Pay for the course",
  lead: "Scan the QR code with your banking app or MoMo. The course opens once the money arrives.",
  payTitle: "Scan and transfer",
  otherPlans: "Or pick another plan",
  group: "Course",
  includes: "Pay once, keep it. Pro is not included.",
  noVoucher: "Fixed price, no discount codes.",
  regular: (price) => `Regular price ${price}`,
  kept: "Pay once, keep it.",
  owned: "You already own this course, there is nothing more to buy.",
  paidTitle: "Your course is open",
  paidBody: "Payment received, thank you. The course is yours, including chapters added later.",
  paidCta: "Go to the course",
  facts: { auto: "The course opens about 10 seconds after the money arrives.", manual: "The course opens once the transfer is confirmed.", mail: "A confirmation email goes out as soon as the course opens." },
  checkout: {
    expired: "This code has expired. If you already transferred, the course still opens when the money arrives.",
    autoNote: "The course opens when the money arrives, usually after about 10 seconds.",
    manualNote: "The course opens once the owner confirms, and you get an email.",
    claimedAuto: "Noted. Waiting for the money: keep this page open, the course opens when the bank reports it (usually under a minute).",
    claimed: "Transfer reported. The course opens as soon as the owner confirms, and you get an email.",
    claimAsk: (amount, memo) => `Have you sent ${amount} with the memo ${memo} in your banking app? The course opens about a minute after the money arrives, so you usually don't need this button.`,
  },
};

export const courseCopy = (locale: Locale) => (locale === "vi" ? vi : en);

export const isCourseOrder = (order?: Pick<ProOrder, "tier"> | null) => order?.tier === "COURSE";

// Giá thường chỉ nhắc khi giá đang bán thấp hơn.
export const regularLine = (course: CourseOffer, locale: Locale) => (course.priceVnd < course.listPriceVnd ? courseCopy(locale).regular(formatVnd(course.listPriceVnd)) : null);

// Đơn khoá học vừa thấy mở nay không còn mở, và API không chào bán khoá học nữa: đã trả xong. Đơn hết hạn hay bị huỷ thì khoá
// học vẫn còn được chào bán.
export const isCoursePaid = (seen: CourseOffer | null, hasOpenOrder: boolean, offer?: CourseOffer | null) => seen !== null && !hasOpenOrder && !offer;
