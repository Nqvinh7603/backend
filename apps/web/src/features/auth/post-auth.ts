import { AUTH_PREFIXES, safeNext } from "@/features/access/gate";

// Sau đăng ký / lần đăng nhập đầu (05/12/2026, kế hoạch kích hoạt): đưa người mới về đúng trang họ bấm đăng ký (thường là
// bài SQL, mô phỏng Kafka họ thấy trên Threads), không bỏ họ ở trang chủ chung chung.
//   Google:   Spring Boot đưa tài khoản MỚI về /?welcome=1 (tài khoản cũ về /); trang định mở nằm ở cookie sob_next
//             do nút Google đặt khi có ?next=.
//   Mật khẩu: link xác nhận email chỉ xác nhận (không mở phiên, chống login CSRF) rồi đưa về /login/?verified=1; đăng
//             nhập xong loginTarget() đưa về trang định mở (cookie sob_next do form đăng ký đặt, sống 1 ngày) hoặc
//             /welcome/. Nhánh ?login=verified ở dưới chỉ còn cho link cũ.
// Proxy gọi postAuthRedirect ở trang chủ khi đã có phiên: lần đầu → /welcome/?next=<trang định mở>; không phải lần đầu mà
// có trang định mở → về đó.
//
// 09/12/2026 (bắt buộc làm quen 60 giây): trước đây "trang định mở" THẮNG bước chào mừng, nên ai đăng ký từ một trang nội
// dung (bảng khoá, link Threads tới câu hỏi, /me/pro/?gift=…) đều đi thẳng tới trang đó và không bao giờ thấy /welcome/
// (118 đăng ký → 48 welcome_shown). Giờ tài khoản mới LUÔN qua /welcome/ trước, trang định mở đi kèm ?next= (giữ cả query,
// vd. ?gift=, ?voucher=) và xong bước làm quen thì về đúng đó. Ba lớp, để mọi cách đăng nhập (Google, mật khẩu, GitHub sau
// này) đều qua: (1) chuyển hướng ngay sau đăng nhập ở đây, (2) proxy chặn trang cần đăng nhập khi API báo onboarding=true
// (onboardingGate), (3) OnboardingGate phía trình duyệt cho các trang còn lại (hỏi GET /api/welcome, required).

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

// Cookie trình duyệt đặt khi xong / bỏ qua bước làm quen (sống 1 ngày): proxy thôi chuyển hướng ngay, dù bộ nhớ 5 giây của
// nó về phiên còn nói onboarding=true.
export const ONBOARDED_COOKIE = "sr_onb";

function isOnboardingOrHome(path: string) {
  const bare = path.startsWith("/en/") || path === "/en" ? path.slice(3) || "/" : path;
  const pathname = bare.split(/[?#]/)[0];
  return pathname === "/" || pathname === "/welcome" || pathname.startsWith("/welcome/");
}

// Bước làm quen, mang theo trang định mở (đường dẫn nội bộ an toàn, giữ nguyên query như ?gift=, ?voucher=). Trang chủ và
// chính /welcome không mang theo (xong thì về Hôm nay).
export function onboardingPath(isEnglish: boolean, next?: string | null) {
  const target = safeNext(next);
  const base = welcomePath(isEnglish);
  return target && !isOnboardingOrHome(target) ? `${base}?next=${encodeURIComponent(target)}` : base;
}

// Đích chuyển hướng sau đăng nhập, hoặc null (ở lại trang). Thuần, để test.
export function postAuthRedirect({ path, isEnglish, hasSession, nextCookie, search }: PostAuthInput): string | null {
  if (!hasSession || path !== "/") return null;
  const next = safeNext(nextCookie);
  if (isFirstSignIn(search)) return onboardingPath(isEnglish, next);
  return next;
}

export type OnboardingGateInput = {
  // path đã bỏ /en
  path: string;
  isEnglish: boolean;
  // API (GET /api/auth/session) nói tài khoản mới chưa qua bước làm quen
  onboarding: boolean | undefined;
  // chủ site đang "xem với vai trò" / đăng nhập hộ: không bao giờ ép
  viewAs: boolean;
  // cookie sr_onb: vừa xong / bỏ qua
  isDone: boolean;
  // điều hướng của người dùng (không prefetch, không RSC)
  isNavigation: boolean;
  // đường dẫn đang mở (còn /en, có query) để quay lại sau bước làm quen
  target: string;
};

// Proxy, trang cần đăng nhập: tài khoản mới chưa qua bước làm quen → /welcome/?next=<trang này>. Thuần, để test.
export function onboardingGate({ path, isEnglish, onboarding, viewAs, isDone, isNavigation, target }: OnboardingGateInput): string | null {
  if (!onboarding || viewAs || isDone || !isNavigation) return null;
  if (path === "/welcome" || path.startsWith("/welcome/")) return null;
  return onboardingPath(isEnglish, target);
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

// Đích sau khi đăng nhập bằng mật khẩu thành công: vừa xác nhận email (lần đầu) thì bước làm quen kèm ?next=<trang định
// mở>; còn lại trang định mở hoặc trang chủ (form đăng nhập còn hỏi API required cho tài khoản mới đăng nhập lại). Thuần.
export function loginTarget({ next, nextCookie, isVerified, isEnglish }: LoginTargetInput) {
  const target = safeNext(next) ?? safeNext(nextCookie);
  if (isVerified) return onboardingPath(isEnglish, target);
  return target ?? (isEnglish ? "/en/" : "/");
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
