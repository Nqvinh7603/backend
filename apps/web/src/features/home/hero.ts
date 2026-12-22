import type { SceneId } from "@/features/system-map/scenes";
import { localePath, type Locale } from "@/lib/i18n";

export const AI_INTERVIEW_PATH = "/interview/ai/";

// Đích của "Thử chấm một câu": thành viên vào thẳng Phỏng vấn với AI chấm; khách qua đăng nhập rồi quay lại đó, nên với khách đây
// chỉ là link phụ ghi rõ cần tài khoản (nút chính là bài thử 8 câu không cần đăng nhập, 22/12/2026).
export function tryGradingHref(locale: Locale, signedIn: boolean) {
  const target = localePath(locale, AI_INTERVIEW_PATH);
  return signedIn ? target : `${localePath(locale, "/login/")}?next=${encodeURIComponent(target)}`;
}

// Bốn tình huống ở hero trang chủ và câu phỏng vấn miễn phí hỏi về đúng chỗ đó. Tình huống đầu là lúc mở trang.
export const HERO_SCENES = [
  { scene: "redisDown", topic: "caching-redis", slug: "cache-aside-pattern" },
  { scene: "apiDown", topic: "system-design", slug: "load-balancer-how-it-works" },
  { scene: "workerDown", topic: "messaging-kafka", slug: "why-message-broker" },
  { scene: "healthy", topic: "caching-redis", slug: "what-is-cache-where-to-cache" },
] as const satisfies readonly { scene: SceneId; topic: string; slug: string }[];
export type HeroSceneId = (typeof HERO_SCENES)[number]["scene"];
