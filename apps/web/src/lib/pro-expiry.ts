import { intlLocale } from "./format";
import type { Locale } from "./i18n";

// Hạn Pro lưu dạng mốc kết thúc (không tính): cấp tay "tới hết 14/03" lưu 2027-03-14T17:00:00Z = 00:00 ngày 15/03 giờ VN.
// Ngày cuối còn dùng = expiresAt - 1 giây theo giờ Việt Nam, giống ProMails `date(expiresAt.minusSeconds(1))`.
// Mọi chỗ hiện hạn Pro (bảng Người dùng, ngăn chi tiết, /me, /me/pro, menu tài khoản) đi qua đây.
export const PRO_TIME_ZONE = "Asia/Ho_Chi_Minh";

// Mốc của ngày cuối (expiresAt - 1s); chuỗi lạ thì null.
export function proLastMoment(expiresAt: string): Date | null {
  const end = Date.parse(expiresAt);
  return Number.isNaN(end) ? null : new Date(end - 1000);
}

// Ngày cuối còn Pro, định dạng theo giờ VN. Mặc định 14/03/2027 (vi) · 03/14/2027 (en); `options` đổi kiểu (vd. chỉ ngày-tháng: Intl
// viết "27-12" cho tiếng Việt, cả site viết "27/12").
export function formatProLastDay(locale: Locale, expiresAt: string, options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" }): string {
  const last = proLastMoment(expiresAt);
  if (!last) return expiresAt;
  const text = new Intl.DateTimeFormat(intlLocale(locale), { ...options, timeZone: PRO_TIME_ZONE }).format(last);
  return locale === "vi" ? text.replaceAll("-", "/") : text;
}
