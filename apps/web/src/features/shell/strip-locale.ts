import { localePath, type Locale } from "@/lib/i18n";

// Bỏ tiền tố ngôn ngữ. Lúc prerender, usePathname() trên server là đường thật của route (/vi/login), còn trình duyệt
// thấy /login (proxy viết lại ngầm sang /vi): phải bỏ cả /vi, không thì server vẽ khung app đầy đủ còn trình duyệt
// vẽ màn đăng nhập đứng riêng, React báo lệch hydrate (#418).
export function stripLocale(pathname: string) {
  return pathname.replace(/^\/(en|vi)(?=\/|$)/, "") || "/";
}

// Đường dẫn như trên thanh địa chỉ, luôn có / ở cuối: server (usePathname() là /vi/pro) và trình duyệt (/pro/) ra cùng một chuỗi, nên
// link mang trang đang xem dựng sẵn trong HTML không lệch hydrate.
export function visiblePath(locale: Locale, pathname: string) {
  return localePath(locale, `${stripLocale(pathname).replace(/\/+$/, "")}/`);
}
