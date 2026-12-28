import type { SceneId } from "@/features/system-map/scenes";

// Bốn tình huống ở hero trang chủ và câu phỏng vấn miễn phí hỏi về đúng chỗ đó. Tình huống đầu là lúc mở trang.
export const HERO_SCENES = [
  { scene: "redisDown", topic: "caching-redis", slug: "cache-aside-pattern" },
  { scene: "apiDown", topic: "system-design", slug: "load-balancer-how-it-works" },
  { scene: "workerDown", topic: "messaging-kafka", slug: "why-message-broker" },
  { scene: "healthy", topic: "caching-redis", slug: "what-is-cache-where-to-cache" },
] as const satisfies readonly { scene: SceneId; topic: string; slug: string }[];
export type HeroSceneId = (typeof HERO_SCENES)[number]["scene"];
