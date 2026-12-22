import { safeNext } from "@/features/access/gate";
import { giftFromSearch, isGiftCode } from "@/features/pro/gift";

export type AuthMode = "login" | "signup";
type Param = string | string[] | undefined;

const first = (value: Param) => (Array.isArray(value) ? value[0] : value);

// Màn /login: khách bị chặn ở một trang cần đăng nhập (proxy gửi tới /login?next=…) phần lớn chưa có tài khoản,
// nên mặc định là đăng ký. ?mode= (do link chuyển qua lại đặt) thắng; không có next thì vẫn là đăng nhập như cũ.
export function authMode(params: { next?: Param; mode?: Param }): AuthMode {
  const mode = first(params.mode);
  if (mode === "login" || mode === "signup") return mode;
  return safeNext(first(params.next)) ? "signup" : "login";
}

// Link chuyển chế độ trên /login: giữ nguyên next để xong việc vẫn về đúng trang định mở.
export function authModeHref(loginPath: string, mode: AuthMode, next: Param) {
  const target = safeNext(first(next));
  const query = new URLSearchParams();
  if (target) query.set("next", target);
  query.set("mode", mode);
  return `${loginPath}?${query.toString()}`;
}

// Mã tặng Pro nằm trong trang định mở (/me/pro/?gift=…, link trong bài đăng), hoặc null. Khách bấm link quà bị đưa tới màn
// đăng ký chung, không thấy nhắc gì tới quà thì dễ tưởng nhầm link và thoát (22/12/2026: 3 người xin mã, 0 người nhận).
export function giftInNext(next: Param): string | null {
  const target = safeNext(first(next));
  if (!target) return null;
  const { pathname, search } = new URL(target, "https://steelreed.com");
  if (!/^(\/en)?\/me\/pro\/?$/.test(pathname)) return null;
  const code = giftFromSearch(search);
  return isGiftCode(code) ? code : null;
}
