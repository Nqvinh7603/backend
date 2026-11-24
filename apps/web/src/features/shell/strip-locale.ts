// Bỏ tiền tố ngôn ngữ. Lúc prerender, usePathname() trên server là đường thật của route (/vi/login), còn trình duyệt
// thấy /login (proxy viết lại ngầm sang /vi): phải bỏ cả /vi, không thì server vẽ khung app đầy đủ còn trình duyệt
// vẽ màn đăng nhập đứng riêng, React báo lệch hydrate (#418).
export function stripLocale(pathname: string) {
  return pathname.replace(/^\/(en|vi)(?=\/|$)/, "") || "/";
}
