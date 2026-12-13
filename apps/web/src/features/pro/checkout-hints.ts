import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { proStrings } from "./strings";

// Hai gợi ý thật cạnh bảng gói và mã QR (chủ dự án 13/12/2026): không số bịa, không đồng hồ đếm ngược.

// API chỉ gửi số khi từ 3 người trở lên; dưới 3 (hay API cũ) thì không hiện dòng nào để trang khỏi trông vắng.
export const MIN_PAID_SHOWN = 3;

// Gói 7 ngày: nhãn "Hợp cho buổi phỏng vấn sắp tới" khi lộ trình ôn có buổi phỏng vấn trong 10 ngày.
export const INTERVIEW_PLAN = "PRO_7D";

// "12 người đã mở Pro tuần này", hoặc null khi không có số / dưới 3.
export function paidThisWeekLine(count: number | null | undefined, locale: Locale): string | null {
  if (count == null || !Number.isFinite(count) || count < MIN_PAID_SHOWN) return null;
  return proStrings(locale).paidThisWeek(new Intl.NumberFormat(intlLocale(locale)).format(Math.floor(count)));
}

// Nhãn chỉ để thấy: không đổi gói đang chọn, không tạo đơn (quy tắc tự tạo đơn ở checkout-flow giữ nguyên).
export function interviewBadge(planCode: string, interviewSoon: boolean | undefined, locale: Locale): string | null {
  return interviewSoon === true && planCode === INTERVIEW_PLAN ? proStrings(locale).interviewSoon : null;
}
