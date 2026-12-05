import { safeNext } from "@/features/access/gate";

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
