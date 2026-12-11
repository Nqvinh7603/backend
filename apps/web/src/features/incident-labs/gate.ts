// Cổng của "Sự cố production" (Incident labs, 09/12/2026, chủ dự án: chỉ mình chủ site thấy cho tới lúc ra mắt), cùng kiểu
// Review PR (features/review-pr/gate.ts). Một công tắc ở API: app.incident-labs.public (mặc định false = chỉ OWNER). API trả
// cờ incidentLabs trong /api/auth/session (proxy dùng để 404 trang) và trong /api/me (menu), và tự 404 mọi /api/incident-labs/**.
// Chưa ra mắt: trang không tồn tại với mọi người khác, kể cả khách (404). Ra mắt rồi (cờ mở cho Thành viên / Mọi người,
// 11/12/2026): khách đi đăng nhập rồi quay lại, như trang cần đăng nhập khác.
import { featureAccess, type FeatureAccess, type FeatureLaunch } from "@/features/access/feature-gate";
import type { EffectiveSession } from "@/features/access/view-as";
import { EXERCISE_TAB_PARAM, EXERCISES_PATH } from "@/features/review-pr/gate";

export const INCIDENT_LABS_PATH = "/incident-labs";
// Từ 11/12/2026 danh sách nằm trong Bài tập (/project/?tab=incident-labs, chủ dự án gộp vào Bài tập như Review PR);
// trang một bài giữ URL cũ /incident-labs/<slug>/.
export const INCIDENT_LABS_TAB = "incident-labs";

// path đã qua normalizeGatePath (không còn /en, /vi, đuôi .rsc, chữ hoa…).
export function isIncidentLabsPath(path: string) {
  return path === INCIDENT_LABS_PATH || path.startsWith(`${INCIDENT_LABS_PATH}/`);
}

// /incident-labs (danh sách cũ): sau cổng thì chuyển sang tab Sự cố production của Bài tập.
export function isIncidentLabsListPath(path: string) {
  return path === INCIDENT_LABS_PATH;
}

export function incidentLabsListHref(locale: "vi" | "en") {
  return `${locale === "en" ? "/en" : ""}${EXERCISES_PATH}/?${EXERCISE_TAB_PARAM}=${INCIDENT_LABS_TAB}`;
}

// Bài tập mở với ?tab=incident-labs: proxy hỏi cùng cổng như /incident-labs; ai không qua thì về Bài tập bỏ tham số đó.
export function isIncidentLabsTabRequest(path: string, params: URLSearchParams) {
  return path === EXERCISES_PATH && params.get(EXERCISE_TAB_PARAM) === INCIDENT_LABS_TAB;
}

//   open         phiên hợp lệ có cờ incidentLabs; quản trị "xem với vai trò" thành viên khi đã ra mắt
//   sign_in      khách (hay phiên hết hạn) khi đã ra mắt: đi đăng nhập
//   unavailable  không kiểm được phiên / cờ ra mắt (API chậm / lỗi): 503, không đoán
//   not_found    mọi trường hợp còn lại
export type IncidentLabsAccess = FeatureAccess;

// launch: cờ ra mắt chung (features/access/feature-gate.ts), chỉ dùng khi không có phiên thật.
export function incidentLabsAccess(session: EffectiveSession | null, launch: FeatureLaunch | null = "closed"): IncidentLabsAccess {
  return featureAccess(session, session?.incidentLabs === true, launch, { guestsBrowse: false });
}
