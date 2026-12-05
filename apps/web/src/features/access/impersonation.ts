// "Đăng nhập với tư cách người này" (05/12/2026, chủ dự án chọn đăng nhập hộ thật): chủ site (OWNER) dùng tài khoản của một
// thành viên tối đa 30 phút, ngay trong phiên của mình. API giữ toàn bộ luật (chặn đổi email/mật khẩu, thanh toán, bình luận,
// mọi trang quản trị; ghi nhật ký), ở đây chỉ là phần giao diện: dải báo đếm ngược, thông báo khi bị chặn hay hết giờ.

// /api/me trả trường này khi phiên đang đăng nhập hộ: by = id chủ site, targetId = id thành viên.
export type ImpersonationInfo = { by: number; targetId: number; startedAt: string; expiresAt: string };

// Cookie đánh dấu do API đặt lúc bắt đầu (xoá lúc thoát): proxy không đếm lượt vào (landing) cho trình duyệt đang đăng nhập hộ.
export const IMPERSONATION_COOKIE = "sr_imp";

// Mã lỗi 403 của API khi thao tác bị chặn lúc đăng nhập hộ; client.ts phát sự kiện này để dải báo hiện thông báo.
export const IMPERSONATION_BLOCKED = "impersonation_blocked";
export const IMPERSONATION_BLOCKED_EVENT = "sr:impersonation-blocked";

// Câu báo ngắn khi API chặn (403 impersonation_blocked), theo ngôn ngữ trang (thẻ <html lang>).
export function impersonationBlockedMessage(lang: string | null | undefined): string {
  return lang === "en" ? "Not available while signed in as someone else." : "Không làm được khi đang đăng nhập hộ người khác.";
}

// Nhớ (trong tab) là vừa đăng nhập hộ, để lần tải sau thấy /api/me không còn impersonation thì báo "đã hết giờ".
export const IMPERSONATION_FLAG = "sr_imp_active";

// Số phút còn lại, làm tròn lên (29:01 còn lại → 30), không âm. Hết giờ (hoặc ngày giờ hỏng) → 0.
export function minutesLeft(expiresAt: string, nowMs: number): number {
  const end = Date.parse(expiresAt);
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, Math.ceil((end - nowMs) / 60_000));
}

// Mili giây tới lần đổi số phút kế tiếp (để dải báo chỉ vẽ lại khi số phút đổi), tối thiểu 250 ms; 0 khi đã hết giờ.
export function msUntilNextTick(expiresAt: string, nowMs: number): number {
  const remaining = Date.parse(expiresAt) - nowMs;
  if (!Number.isFinite(remaining) || remaining <= 0) return 0;
  const intoMinute = remaining % 60_000;
  return Math.max(250, intoMinute === 0 ? 60_000 : intoMinute);
}

// Chỉ thành viên thường còn hoạt động, không phải chính mình (API kiểm lại: OWNER/ADMIN/biên tập viên/vai trò có quyền đều bị từ chối).
export function canImpersonate(actorId: number, person: { id: number; role: string; status: string }): boolean {
  return person.id !== actorId && person.role === "MEMBER" && person.status === "ACTIVE";
}
