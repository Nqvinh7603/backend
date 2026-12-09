import type { EffectiveSession } from "@/features/access/view-as";

// Cổng của "Kiểm tra trình độ" (09/12/2026, chủ dự án: chỉ chủ site / quản trị thấy cho tới khi duyệt giao diện trên prod).
// Một công tắc duy nhất ở API: LEVEL_TEST_PUBLIC (mặc định false). API trả cờ levelTest trong /api/auth/session (proxy) và
// /api/me (menu), cờ chung cho khách ở GET /api/level-test/enabled, và tự 404 mọi endpoint thành viên khi tắt.
// Tắt: mọi người khác (kể cả khách, kể cả quản trị đang "xem với vai trò") nhận 404 như trang không tồn tại.

export const LEVEL_TEST_PATH = "/level-test";
// Cookie người mời: link khoe kết quả ?ref=leveltest&by=<mã> (proxy ghi, API đọc khi tài khoản mới đăng nhập lần đầu).
export const LEVEL_TEST_BY_COOKIE = "sr_ltby";
export const LEVEL_TEST_BY_MAX_AGE = 30 * 24 * 60 * 60;

// path đã qua normalizeGatePath (không còn /en, /vi, đuôi .rsc, chữ hoa…).
export function isLevelTestPath(path: string) {
  return path === LEVEL_TEST_PATH || path.startsWith(`${LEVEL_TEST_PATH}/`);
}

//   open         đã ra mắt, hoặc phiên hợp lệ có cờ levelTest
//   unavailable  không biết được (API chậm / lỗi): 503, không đoán
//   not_found    còn lại
export type LevelTestAccess = "open" | "unavailable" | "not_found";

// launched: cờ chung (null = không hỏi được API).
export function levelTestAccess(session: EffectiveSession | null, launched: boolean | null): LevelTestAccess {
  if (launched === true) return "open";
  if (session?.state === "valid" && session.levelTest === true && !session.viewAs) return "open";
  if (session?.state === "unavailable" || (launched === null && !session)) return "unavailable";
  return "not_found";
}

// ?ref=leveltest&by=<mã kết quả>: mã người mời hợp lệ, hoặc null.
export function sharerFrom(ref: string | null | undefined, by: string | null | undefined) {
  if (ref?.trim().toLowerCase() !== "leveltest") return null;
  const value = by?.trim().toLowerCase() ?? "";
  return /^[a-z0-9]{6,16}$/.test(value) ? value : null;
}
