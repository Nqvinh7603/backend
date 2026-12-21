// "Xem với vai trò" cho quản trị (01/12/2026, chủ dự án: xem site như thành viên thường / Pro / khách, "an toàn và chuyên nghiệp").
// Cookie sr_view_as chỉ HẠ quyền của một phiên quản trị thật (bypass), không bao giờ nâng:
//   - phiên không phải quản trị (hoặc không hợp lệ): cookie bị bỏ qua hoàn toàn, nên tự đặt cookie không mở được gì;
//   - quản trị + guest  → coi như chưa đăng nhập (trang cần đăng nhập đi tới đăng nhập, câu free chỉ thẻ chốt);
//   - quản trị + member → thành viên thường (câu pro bị khoá, Phỏng vấn thử bị khoá);
//   - quản trị + pro    → Pro không bypass (đọc câu pro trong vùng bảo vệ) nhưng KHÔNG ghi lượt xem / hạn mức (proxy).
//   - quản trị + max    → Pro Max (11/12/2026): ở proxy y như pro (API cũng trả tier PRO cho thành viên Max; Max là quyền riêng
//                         ở API), còn giao diện biết viewAs = "max" để vẽ như người có Max (thẻ "Gói của bạn", menu tầm MAX);
//                         riêng câu chỉ có ở Pro Max (access max): max đọc được, pro thì thấy trang khoá Max (21/12/2026).
// Cookie không phải thông tin xác thực (không mang quyền gì), nên trình duyệt đọc được để vẽ dải báo và đổi giao diện.
import type { SessionInfo } from "./server/session-check";

export const VIEW_AS_COOKIE = "sr_view_as";
export const VIEW_AS_ROLES = ["guest", "member", "pro", "max"] as const;
export type ViewAs = (typeof VIEW_AS_ROLES)[number];

export function parseViewAs(value: string | null | undefined): ViewAs | null {
  return VIEW_AS_ROLES.find((role) => role === value) ?? null;
}

export type EffectiveSession = SessionInfo & { viewAs?: ViewAs };

export function applyViewAs(session: SessionInfo, cookie: string | null | undefined): EffectiveSession {
  const role = parseViewAs(cookie);
  if (!role || session.state !== "valid" || session.bypass !== true) return session;
  if (role === "guest") return { state: "invalid", viewAs: role };
  return { state: "valid", tier: role === "member" ? "MEMBER" : "PRO", bypass: false, viewAs: role, ...(role === "max" ? { maxQuestions: true } : {}) };
}
