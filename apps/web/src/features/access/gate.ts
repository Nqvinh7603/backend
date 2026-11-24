// Ai xem được gì: khách đọc được trang chủ, bài viết, thư viện bài và trang tác giả; phần học và luyện cần đăng nhập.
// Dùng chung cho proxy.ts (chặn ở server, trước khi trả HTML) và sidebar (hiện ổ khoá), để hai nơi không lệch nhau.
export const GATED_PREFIXES = ["/roadmap", "/book", "/cheatsheet", "/review", "/interview", "/architecture", "/project", "/me", "/admin"] as const;

// Cookie phiên do Spring Boot đặt (httpOnly). Proxy chỉ xem có cookie hay không; phiên hết hạn thì trang tự hỏi lại /api/me.
export const SESSION_COOKIE = "SESSION";
// Trang định mở trước khi đi đăng nhập Google; đăng nhập xong quay về đây.
export const NEXT_COOKIE = "sob_next";

// path đã bỏ tiền tố /en.
export function isGated(path: string) {
  return GATED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

// Chỉ nhận đường dẫn nội bộ, tránh open redirect (//evil.com, https://…).
export function safeNext(value: string | null | undefined) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : null;
}
