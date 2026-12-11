import type { EffectiveSession } from "@/features/access/view-as";

// Cổng chung của tính năng sau cờ (bảng feature_flag, /admin/access): Sổ tay, Review PR, Sự cố production.
// Phiên hợp lệ mang cờ của chính nó (API tính trong /api/auth/session). Khách (và quản trị "xem với vai trò") không có cờ
// riêng, nên dựa vào cờ ra mắt chung (GET /api/features/launched, features/access/server/launched-features.ts):
//   everyone  ra mắt cho Mọi người    members  ra mắt cho Thành viên    closed  chưa ra mắt (hay chỉ một nhóm hẹp hơn)
export type FeatureLaunch = "everyone" | "members" | "closed";

//   open         trả trang
//   sign_in      khách, tính năng đã mở cho thành viên: đi đăng nhập rồi quay lại (cổng đăng nhập ở proxy, như mục Phỏng vấn)
//   unavailable  không biết được (API chậm / lỗi): 503, không đoán
//   not_found    còn lại: 404 như trang không tồn tại, không lộ là có tính năng này
export type FeatureAccess = "open" | "sign_in" | "unavailable" | "not_found";

// hasFlag: cờ của phiên hợp lệ. launch: cờ ra mắt chung (null = không hỏi được API; chỉ cần khi không có phiên thật).
// guestsBrowse: khách xem được trang khi ra mắt cho Mọi người (Sổ tay: mục lục + bản xem trước); không thì khách luôn đi đăng nhập.
export function featureAccess(session: EffectiveSession | null, hasFlag: boolean, launch: FeatureLaunch | null, { guestsBrowse }: { guestsBrowse: boolean }): FeatureAccess {
  if (session?.state === "unavailable") return "unavailable";
  if (session?.state === "valid" && !session.viewAs) return hasFlag ? "open" : "not_found";
  // Quản trị "xem với vai trò" thành viên / Pro: thấy đúng như vai trò đó (mở khi đã ra mắt cho thành viên trở lên).
  if (session?.state === "valid") return launch === null ? "unavailable" : launch === "closed" ? "not_found" : "open";
  // Khách: không cookie, phiên hết hạn, hay quản trị "xem với vai trò" khách.
  if (launch === null) return "unavailable";
  if (launch === "closed") return "not_found";
  return launch === "everyone" && guestsBrowse ? "open" : "sign_in";
}

// Cần hỏi cờ ra mắt chung không (phiên hợp lệ thật đã có cờ riêng, API lỗi thì đằng nào cũng 503).
export function needsLaunch(session: EffectiveSession | null) {
  if (!session) return true;
  if (session.state === "unavailable") return false;
  return session.state !== "valid" || Boolean(session.viewAs);
}
