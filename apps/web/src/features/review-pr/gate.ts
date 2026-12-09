// Cổng của "Review PR do AI viết" (07/12/2026, chủ dự án: chỉ mình chủ site thấy cho tới lúc ra mắt).
// Một công tắc duy nhất nằm ở API: REVIEW_PR_PUBLIC (mặc định false = chỉ OWNER). API trả cờ reviewPr trong /api/auth/session
// (proxy dùng để 404 trang) và trong /api/me (menu), và tự 404 mọi endpoint /api/review-pr/** cho người khác.
// Trang không tồn tại với mọi người khác, kể cả khách: 404 chứ không mời đăng nhập, để không lộ là có tính năng này.
import type { EffectiveSession } from "@/features/access/view-as";

export const REVIEW_PR_PATH = "/review-pr";
// Từ 08/12/2026 danh sách nằm trong Bài tập (/project/?tab=review-pr, chủ dự án gộp vào Bài tập); trang một bài giữ URL cũ.
// Tham số là "tab" chứ không "kind": danh sách Java đã dùng ?kind= cho Viết code / Sửa code AI.
export const EXERCISES_PATH = "/project";
export const EXERCISE_TAB_PARAM = "tab";
export const REVIEW_PR_TAB = "review-pr";

// path đã qua normalizeGatePath (không còn /en, /vi, đuôi .rsc, chữ hoa…).
export function isReviewPrPath(path: string) {
  return path === REVIEW_PR_PATH || path.startsWith(`${REVIEW_PR_PATH}/`);
}

// /review-pr (danh sách cũ): sau cổng thì chuyển sang tab Review PR của Bài tập.
export function isReviewPrListPath(path: string) {
  return path === REVIEW_PR_PATH;
}

export function reviewPrListHref(locale: "vi" | "en") {
  return `${locale === "en" ? "/en" : ""}${EXERCISES_PATH}/?${EXERCISE_TAB_PARAM}=${REVIEW_PR_TAB}`;
}

// Bài tập mở với ?tab=review-pr: proxy hỏi cùng cổng như /review-pr; ai không qua thì về Bài tập không có tham số đó
// (đúng trang mọi người vẫn thấy, không 404 để khỏi lộ là có tab).
export function isReviewPrTabRequest(path: string, params: URLSearchParams) {
  return path === EXERCISES_PATH && params.get(EXERCISE_TAB_PARAM) === REVIEW_PR_TAB;
}

export function withoutReviewPrTab(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  next.delete(EXERCISE_TAB_PARAM);
  const search = next.toString();
  return search ? `?${search}` : "";
}

//   open         phiên hợp lệ có cờ reviewPr (sau khi áp "xem với vai trò": vai trò nào cũng mất cờ)
//   unavailable  không kiểm được phiên (API chậm / lỗi): 503, không đoán
//   not_found    mọi trường hợp còn lại, kể cả khách và phiên hết hạn
export type ReviewPrAccess = "open" | "unavailable" | "not_found";

export function reviewPrAccess(session: EffectiveSession | null): ReviewPrAccess {
  if (!session) return "not_found";
  if (session.state === "unavailable") return "unavailable";
  return session.state === "valid" && session.reviewPr === true && !session.viewAs ? "open" : "not_found";
}
