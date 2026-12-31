import { localePath, type Locale } from "@/lib/i18n";

// Đường tới giỏ hàng (31/12/2026). Mọi nút mua đều tới đây: xem lại đơn, đồng ý điều khoản rồi mới có đơn và mã QR.
// plan là mã gói / combo / khoá học (PRO_3M, COURSE_EWALLET…); sổ tay đi bằng id (?notebook=java-core, hoặc all).
export const CART_PATH = "/cart/";

export function cartPath(plan: string, voucher?: string | null) {
  return `${CART_PATH}?plan=${encodeURIComponent(plan)}${voucher ? `&voucher=${encodeURIComponent(voucher)}` : ""}`;
}

export const cartHref = (locale: Locale, plan: string, voucher?: string | null) => localePath(locale, cartPath(plan, voucher));
export const notebookCartHref = (locale: Locale, id: string) => localePath(locale, `${CART_PATH}?notebook=${encodeURIComponent(id)}`);

// Đặt hàng xong thì sang trang thanh toán. ordered=1: đơn đã qua giỏ hàng, proxy không đưa ngược về giỏ (isCartEntry).
export const paymentHref = (locale: Locale, plan: string) => `${localePath(locale, "/me/pro/")}?plan=${encodeURIComponent(plan)}&ordered=1`;

// Link mua cũ trong email, bài đăng, thông báo: /me/pro/?plan=… Tới giỏ hàng, giữ nguyên query. Link quà (?gift=) thì không.
export function isCartEntry(path: string, query: URLSearchParams) {
  return /^\/me\/pro\/?$/.test(path) && query.has("plan") && !query.has("gift") && query.get("ordered") !== "1";
}
