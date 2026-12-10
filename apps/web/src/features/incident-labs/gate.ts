// Cổng của "Sự cố production" (Incident labs, 09/12/2026, chủ dự án: chỉ mình chủ site thấy cho tới lúc ra mắt), cùng kiểu
// Review PR (features/review-pr/gate.ts). Một công tắc ở API: app.incident-labs.public (mặc định false = chỉ OWNER). API trả
// cờ incidentLabs trong /api/auth/session (proxy dùng để 404 trang) và trong /api/me (menu), và tự 404 mọi /api/incident-labs/**.
// Trang không tồn tại với mọi người khác, kể cả khách: 404 chứ không mời đăng nhập, để không lộ là có tính năng này.
import type { EffectiveSession } from "@/features/access/view-as";

export const INCIDENT_LABS_PATH = "/incident-labs";

// path đã qua normalizeGatePath (không còn /en, /vi, đuôi .rsc, chữ hoa…).
export function isIncidentLabsPath(path: string) {
  return path === INCIDENT_LABS_PATH || path.startsWith(`${INCIDENT_LABS_PATH}/`);
}

//   open         phiên hợp lệ có cờ incidentLabs (sau khi áp "xem với vai trò": vai trò nào cũng mất cờ)
//   unavailable  không kiểm được phiên (API chậm / lỗi): 503, không đoán
//   not_found    mọi trường hợp còn lại, kể cả khách và phiên hết hạn
export type IncidentLabsAccess = "open" | "unavailable" | "not_found";

export function incidentLabsAccess(session: EffectiveSession | null): IncidentLabsAccess {
  if (!session) return "not_found";
  if (session.state === "unavailable") return "unavailable";
  return session.state === "valid" && session.incidentLabs === true && !session.viewAs ? "open" : "not_found";
}
