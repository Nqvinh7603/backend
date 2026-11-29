import type { Locale } from "@/lib/i18n";

// Bảy nhóm của mục Phỏng vấn (chủ dự án 29/11/2026: hai mươi chủ đề "nhiều quá"). Một nguồn duy nhất: trang Phỏng vấn
// hiện bảy thẻ nhóm, trang nhóm /interview/<nhóm>/ lọc theo chủ đề con, Ôn lại và Phỏng vấn thử lọc theo nhóm,
// thứ tự chủ đề toàn site (câu sau / chủ đề tiếp theo) theo thứ tự ở đây.
// URL câu hỏi giữ nguyên /interview/<chủ đề>/<slug>/; trang chủ đề /interview/<chủ đề>/ là trang nhóm đã lọc sẵn chủ đề đó.
// id nhóm không trùng id chủ đề (groups.test.ts kiểm); "database", "spring" trùng khu vực cũ nên legacy-redirects bỏ qua chúng.
export type InterviewGroup = {
  id: string;
  title: Record<Locale, string>;
  description: Record<Locale, string>;
  topics: readonly string[];
};

export const INTERVIEW_GROUPS: readonly InterviewGroup[] = [
  {
    id: "java",
    title: { vi: "Java & JVM", en: "Java & JVM" },
    description: { vi: "Ngôn ngữ Java, JVM và bộ nhớ, collection và thuật toán, lập trình đồng thời.", en: "The Java language, the JVM and memory, collections and algorithms, concurrency." },
    topics: ["java-core", "jvm", "collections-dsa", "concurrency"],
  },
  {
    id: "oop",
    title: { vi: "OOP & Design pattern", en: "OOP & design patterns" },
    description: { vi: "Nguyên lý hướng đối tượng, SOLID, design pattern và clean code.", en: "Object-oriented principles, SOLID, design patterns and clean code." },
    topics: ["oop-design"],
  },
  {
    id: "spring",
    title: { vi: "Spring & API", en: "Spring & APIs" },
    description: { vi: "Spring Boot, JPA và Hibernate, thiết kế REST API, kiểm thử.", en: "Spring Boot, JPA and Hibernate, REST API design, testing." },
    topics: ["spring-boot", "jpa-hibernate", "web-api", "testing"],
  },
  {
    id: "database",
    title: { vi: "Database", en: "Databases" },
    description: { vi: "Truy vấn SQL và index, thiết kế dữ liệu và mở rộng, transaction và khoá.", en: "SQL queries and indexes, data modeling and scaling, transactions and locking." },
    topics: ["sql-queries", "data-modeling", "transactions"],
  },
  {
    id: "distributed",
    title: { vi: "Hệ thống phân tán", en: "Distributed systems" },
    description: { vi: "System design, microservices, cache với Redis, messaging với Kafka.", en: "System design, microservices, caching with Redis, messaging with Kafka." },
    topics: ["system-design", "microservices", "caching-redis", "messaging-kafka"],
  },
  {
    id: "devops-security",
    title: { vi: "DevOps & Bảo mật", en: "DevOps & security" },
    description: { vi: "Docker, CI/CD, cloud, quan sát hệ thống và bảo mật ứng dụng.", en: "Docker, CI/CD, cloud, observability and application security." },
    topics: ["devops", "security"],
  },
  {
    id: "ai-soft-skills",
    title: { vi: "AI & kỹ năng mềm", en: "AI & soft skills" },
    description: { vi: "Làm việc với LLM trong backend và các câu hỏi hành vi.", en: "Working with LLMs in a backend, and behavioral questions." },
    topics: ["ai-llm", "behavioral"],
  },
];

const GROUP_BY_ID = new Map(INTERVIEW_GROUPS.map((group) => [group.id, group]));
const GROUP_BY_TOPIC = new Map(INTERVIEW_GROUPS.flatMap((group) => group.topics.map((topic) => [topic, group] as const)));
const TOPIC_RANK = new Map(INTERVIEW_GROUPS.flatMap((group) => group.topics).map((topic, index) => [topic, index]));

export function interviewGroup(id: string): InterviewGroup | undefined {
  return GROUP_BY_ID.get(id);
}

export function isInterviewGroupId(id: string) {
  return GROUP_BY_ID.has(id);
}

export function groupOfTopic(topic: string): InterviewGroup | undefined {
  return GROUP_BY_TOPIC.get(topic);
}

// Vị trí chủ đề theo thứ tự nhóm; chủ đề chưa xếp nhóm (thư mục mới) đứng cuối.
export function topicRank(topic: string) {
  return TOPIC_RANK.get(topic) ?? Number.MAX_SAFE_INTEGER;
}
