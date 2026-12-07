import { AUTH_PREFIXES, safeNext } from "@/features/access/gate";

// Sau đăng ký / lần đăng nhập đầu (05/12/2026, kế hoạch kích hoạt): đưa người mới về đúng trang họ bấm đăng ký (thường là
// bài SQL, mô phỏng Kafka họ thấy trên Threads), không bỏ họ ở trang chủ chung chung.
//   Google:   Spring Boot đưa tài khoản MỚI về /?welcome=1 (tài khoản cũ về /); trang định mở nằm ở cookie sob_next
//             do nút Google đặt khi có ?next=.
//   Mật khẩu: link xác nhận email chỉ xác nhận (không mở phiên, chống login CSRF) rồi đưa về /login/?verified=1; đăng
//             nhập xong loginTarget() đưa về trang định mở (cookie sob_next do form đăng ký đặt, sống 1 ngày) hoặc
//             /welcome/. Nhánh ?login=verified ở dưới chỉ còn cho link cũ.
// Proxy gọi postAuthRedirect ở trang chủ khi đã có phiên: có trang định mở → về đó; không có mà là lần đầu → /welcome/.
// API cũ không có ?welcome=1 nên người mới qua Google vẫn về trang chủ như trước (không vỡ gì).

export const NEXT_MAX_AGE_SIGNUP = 86_400;

export type PostAuthInput = {
  // path đã bỏ /en, vd. "/" hay "/practice/sql/"
  path: string;
  isEnglish: boolean;
  hasSession: boolean;
  // giá trị cookie sob_next (đã giải mã), có thể rác
  nextCookie: string | null | undefined;
  search: URLSearchParams;
};

// Lần đăng nhập đầu của tài khoản: Google tạo tài khoản mới, hoặc vừa bấm link xác nhận email.
export function isFirstSignIn(search: URLSearchParams) {
  return search.get("welcome") === "1" || search.get("login") === "verified";
}

export function welcomePath(isEnglish: boolean) {
  return isEnglish ? "/en/welcome/" : "/welcome/";
}

// Đích chuyển hướng sau đăng nhập, hoặc null (ở lại trang). Thuần, để test.
export function postAuthRedirect({ path, isEnglish, hasSession, nextCookie, search }: PostAuthInput): string | null {
  if (!hasSession || path !== "/") return null;
  const next = safeNext(nextCookie);
  if (next) return next;
  return isFirstSignIn(search) ? welcomePath(isEnglish) : null;
}

export type LoginTargetInput = {
  // ?next= của màn đăng nhập
  next: string | null;
  // giá trị cookie sob_next (đã giải mã)
  nextCookie: string | null;
  // ?verified=1: vừa bấm link xác nhận email (link không mở phiên, xem PasswordAuthController#verify)
  isVerified: boolean;
  isEnglish: boolean;
};

// Đích sau khi đăng nhập bằng mật khẩu thành công: trang định mở; không có mà vừa xác nhận email (lần đầu) thì bước
// chào mừng; còn lại trang chủ. Thuần, để test.
export function loginTarget({ next, nextCookie, isVerified, isEnglish }: LoginTargetInput) {
  const target = safeNext(next) ?? safeNext(nextCookie);
  if (target) return target;
  if (isVerified) return welcomePath(isEnglish);
  return isEnglish ? "/en/" : "/";
}

// Link "Đăng ký" / "Đăng nhập" ở đầu trang: mang theo trang đang xem (?next=) để xong việc quay lại đúng chỗ. Trang chủ,
// màn xác thực và /welcome không mang theo (không có gì để quay về).
export function withNextHref(href: string, pathname: string | null | undefined) {
  const current = safeNext(pathname);
  if (!current) return href;
  const path = current.startsWith("/en/") || current === "/en" ? current.slice(3) || "/" : current;
  const isSkipped = path === "/" || path.startsWith("/welcome") || AUTH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  if (isSkipped) return href;
  return `${href}${href.includes("?") ? "&" : "?"}next=${encodeURIComponent(current)}`;
}
