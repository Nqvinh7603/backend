import type { TopicArtId } from "@/features/interview/topic-art";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { stageLook } from "@/features/roadmap/stage-look";
import type { PostArtId } from "./components/post-art";

// Màu và hình của một bài: màu theo chặng lộ trình (không thuộc chặng nào thì theo khu vực), hình theo từ khoá trong slug, không có
// thì theo khu vực. Slug vi và en giống nhau nên hai ngôn ngữ luôn cùng hình. Hàm thuần, tính trên server.
export type PostLook = { cover: CoverId; art: TopicArtId | PostArtId };

// Thứ tự là ưu tiên: quy tắc hẹp đứng trước. So theo từ nguyên trong slug ("rag" không khớp "storage").
const RULES: [PostLook["art"], string][] = [
  ["chat", "chat|realtime|he-thong-thong-bao|news-feed"],
  ["money", "thanh-toan|vi-dien-tu|ledger|vnpay|gio-hang|doi-soat"],
  ["talk", "mentoring|luong-mong-muon|trade-off|chia-viec|giai-quyet-van-de|postmortem"],
  ["shield", "security|owasp|jwt|ma-hoa|mat-khau|rbac|oauth2|prompt-injection|refresh-token"],
  ["network", "llm|agent|rag|vector|ai-viet|code-ai"],
  ["database", "mybatis"],
  ["qa", "test|testcontainers|flaky|code-review|clean-code"],
  ["distributed", "kafka"],
  ["queue", "rabbitmq|message-broker|saga|outbox"],
  ["monitor", "observability|logging|tracing|actuator|explain-analyze|debug"],
  ["cloud", "ec2|s3|aws|terraform"],
  ["git", "git|gitlab|gitops|ci-cd"],
  ["kubernetes", "kubernetes"],
  ["devops", "docker|deploy|nginx|ansible|twelve-factor"],
  ["clock", "cron-job|datetime|ngay-gio|timeout|lap-lich|sap-xep-lich|uoc-luong|rate-limiting"],
  ["memory", "jvm|garbage-collector|redis|cache|kernel|bo-nho|io-model"],
  ["api", "rest|dto|grpc|tcp|api|dig|gateway"],
  ["threads", "thread|lock|locks|locking|concurrency|deadlock|completablefuture|dong-thoi"],
  ["database", "sql|mysql|postgresql|database|jpa|orm|index|transaction|cte|mybatis|data-modeling"],
  ["dsa", "thuat-toan|de-quy|do-thi|heap|cau-truc-du-lieu"],
];
const PATTERNS = RULES.map(([art, words]) => [art, new RegExp(`-(${words})-`)] as const);

const AREA_LOOKS: Record<string, PostLook> = {
  "java-core": { cover: "java-core", art: "java" },
  "oop-design": { cover: "java-concurrency", art: "oop" },
  concurrency: { cover: "java-concurrency", art: "threads" },
  database: { cover: "database", art: "database" },
  spring: { cover: "spring", art: "spring" },
  "api-web": { cover: "spring", art: "api" },
  "devops-tooling": { cover: "docker-devops", art: "devops" },
  security: { cover: "docker-devops", art: "shield" },
  "system-design": { cover: "system-design", art: "distributed" },
  messaging: { cover: "system-design", art: "queue" },
  dsa: { cover: "automation-testing", art: "dsa" },
};
const OTHER: PostLook = { cover: "all", art: "post" };

export function postLook(post: { slug: string; area?: string }, stageId?: string): PostLook {
  const area = (post.area && AREA_LOOKS[post.area]) || OTHER;
  return { cover: stageId ? stageLook(stageId).cover : area.cover, art: PATTERNS.find(([, pattern]) => pattern.test(`-${post.slug}-`))?.[0] ?? area.art };
}
