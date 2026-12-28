import type { QuestionCard } from "./deck";

// Hai câu tiêu biểu của mỗi nhóm, in ngay ở mục lục: người đọc thấy người phỏng vấn hỏi gì trước khi bấm vào. Chọn câu có tình
// huống cụ thể, không chọn câu "X là gì". Câu bị ẩn hay đổi slug thì bỏ qua, group-hooks.test.ts báo.
export const GROUP_HOOKS: Record<string, readonly string[]> = {
  java: ["mutable-key-hashmap-treeset", "java-memory-leak-basics"],
  oop: ["singleton-pattern-java-spring", "strategy-pattern-spring"],
  spring: ["idempotency-key-rest-api", "jpa-n-plus-one-query-count-test"],
  qa: ["selenium-stale-element-flaky-tests", "selenium-locator-strategy-stable-selectors"],
  database: ["why-index-not-used-sargable-query", "synchronized-transactional-lock-before-commit"],
  distributed: ["kafka-consumer-thread-pool-offset-loss", "cache-stampede-early-refresh-stale-while-revalidate"],
  "devops-security": ["jvm-container-crashloop-oomkilled-debug", "vps-docker-compose-blue-green-rollback"],
  "ai-soft-skills": ["reviewing-ai-generated-pr", "deadline-pressure-estimate-communication"],
};

export type GroupHook = { title: string; href: string };

export function hooksOf(groupId: string, deck: readonly Pick<QuestionCard, "title" | "href">[]): GroupHook[] {
  return (GROUP_HOOKS[groupId] ?? []).flatMap((slug) => {
    const card = deck.find((item) => item.href.endsWith(`/${slug}/`));
    return card ? [{ title: card.title, href: card.href }] : [];
  });
}
