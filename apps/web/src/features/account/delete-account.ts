import type { Locale } from "@/lib/i18n";

// Tự xoá tài khoản (DELETE /api/me/account): chữ phải gõ, cách xác thực lại và lỗi của API theo mã. Không có React ở đây.

// Mã lỗi ổn định của API (AccountDeletionException) mà giao diện có câu riêng.
export type DeleteErrorCode = "confirmation_mismatch" | "wrong_password" | "reauth_required" | "staff_account" | "rate_limited";
const KNOWN: readonly string[] = ["confirmation_mismatch", "wrong_password", "reauth_required", "staff_account", "rate_limited"];

// Chữ người dùng gõ để xác nhận: XOA ở bản tiếng Việt, DELETE ở bản tiếng Anh (API nhận cả hai).
export function confirmWord(locale: Locale) {
  return locale === "en" ? "DELETE" : "XOA";
}

// Hoa thường và dấu không quan trọng: "xoá", "Xóa" và "XOA" là một (giống DeletionRules ở API).
export function isConfirmed(typed: string, locale: Locale) {
  const plain = typed.normalize("NFD").replace(/\p{M}/gu, "").trim().toUpperCase();
  return plain === confirmWord(locale);
}

// Tài khoản có mật khẩu xác nhận bằng mật khẩu; không có mật khẩu thì đăng nhập lại (trong 10 phút) bằng Google, hoặc
// bằng GitHub khi tài khoản không có cả Google (tạo bằng GitHub).
export function reauthMode(user: { hasPassword?: boolean; hasGoogle?: boolean }): "password" | "google" | "github" {
  if (user.hasPassword) return "password";
  return user.hasGoogle === false ? "github" : "google";
}

// Chủ site và quản trị viên phải được hạ vai trò trước (API trả 409 staff_account): báo ngay, không cho bấm.
export function isStaffRole(role?: string) {
  return role === "OWNER" || role === "ADMIN";
}

// Nút "Đăng nhập lại bằng Google": API giữ đường về cố định /me/?reauth=1#delete-account (theo ngôn ngữ).
export function googleReauthHref(locale: Locale, provider: "google" | "github" = "google") {
  return `/api/auth/login?then=delete-account&locale=${locale}${provider === "github" ? "&provider=github" : ""}`;
}

export function deleteErrorCode(code?: string): DeleteErrorCode | "other" {
  return code && KNOWN.includes(code) ? (code as DeleteErrorCode) : "other";
}
