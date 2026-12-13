import { localePath, type Locale } from "@/lib/i18n";

export const AI_INTERVIEW_PATH = "/interview/ai/";

// Đích của nút chính "Thử chấm một câu": thành viên vào thẳng Phỏng vấn với AI chấm, khách qua đăng nhập rồi quay lại đó.
export function tryGradingHref(locale: Locale, signedIn: boolean) {
  const target = localePath(locale, AI_INTERVIEW_PATH);
  return signedIn ? target : `${localePath(locale, "/login/")}?next=${encodeURIComponent(target)}`;
}
