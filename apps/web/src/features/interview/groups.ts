import type { Locale } from "@/lib/i18n";

// Thứ tự chủ đề trong nhóm là thứ tự học, dễ trước khó sau (chủ dự án 30/11/2026: "đi dễ đến khó").
// Các nhóm của mục Phỏng vấn (bảy nhóm, thêm Tester & QA 14/12) (chủ dự án 29/11/2026: hai mươi chủ đề "nhiều quá"). Một nguồn duy nhất: trang Phỏng vấn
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
    description: { vi: "Ngôn ngữ Java, collection và thuật toán, lập trình đồng thời, JVM và bộ nhớ.", en: "The Java language, collections and algorithms, concurrency, the JVM and memory." },
    topics: ["java-core", "collections-dsa", "concurrency", "jvm"],
  },
  {
    id: "oop",
    title: { vi: "OOP & Design pattern", en: "OOP & design patterns" },
    description: { vi: "Nguyên lý hướng đối tượng, SOLID, design pattern và clean code.", en: "Object-oriented principles, SOLID, design patterns and clean code." },
    topics: ["oop-design"],
  },
  {
    id: "spring",
    // Bảo mật chuyển về đây 25/12/2026: chủ dự án tìm Spring Security trong nhóm Spring mà không thấy (trước nằm ở DevOps & Bảo mật).
    title: { vi: "Spring, API & bảo mật", en: "Spring, APIs & security" },
    description: { vi: "REST API, Spring Boot và AOP, Spring Data JPA, Spring Security với JWT và OAuth2, viết test cho code.", en: "REST APIs, Spring Boot and AOP, Spring Data JPA, Spring Security with JWT and OAuth2, testing your code." },
    topics: ["web-api", "spring-boot", "jpa-hibernate", "security", "testing"],
  },
  // Nhóm riêng cho tester (chủ dự án 14/12/2026): trước nằm trong Spring & API, tester không tìm thấy phần của mình.
  {
    id: "qa",
    title: { vi: "Tester & QA", en: "Tester & QA" },
    description: { vi: "Manual test, thiết kế test case, Selenium với Java, framework test, test flaky và CI.", en: "Manual testing, test case design, Selenium with Java, test frameworks, flaky tests and CI." },
    topics: ["automation-testing"],
  },
  {
    id: "database",
    title: { vi: "Database", en: "Databases" },
    description: { vi: "Truy vấn SQL và index, transaction và khoá, thiết kế dữ liệu và mở rộng.", en: "SQL queries and indexes, transactions and locking, data modeling and scaling." },
    topics: ["sql-queries", "transactions", "data-modeling"],
  },
  {
    id: "distributed",
    title: { vi: "Hệ thống phân tán", en: "Distributed systems" },
    description: { vi: "Cache với Redis, messaging với Kafka, microservices, rồi system design.", en: "Caching with Redis, messaging with Kafka, microservices, then system design." },
    topics: ["caching-redis", "messaging-kafka", "microservices", "system-design"],
  },
  {
    id: "devops-security",
    // id giữ "devops-security" để URL nhóm cũ không gãy.
    title: { vi: "DevOps & Cloud", en: "DevOps & cloud" },
    description: { vi: "Git, Docker, CI/CD, rồi tới Kubernetes, AWS và quan sát hệ thống.", en: "Git, Docker, CI/CD, then Kubernetes, AWS and observability." },
    topics: ["devops"],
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

// Chủ đề xếp theo nhóm Phỏng vấn cho ô chọn (Đấu nhanh, Phỏng vấn AI): nhóm rỗng bỏ, chủ đề chưa xếp nhóm vào "Khác" cuối.
export function groupTopicOptions(topics: readonly { id: string; title: string }[], locale: Locale) {
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  const groups = INTERVIEW_GROUPS.map((group) => ({
    label: group.title[locale],
    options: group.topics.flatMap((id) => {
      const topic = byId.get(id);
      return topic ? [{ value: topic.id, label: topic.title }] : [];
    }),
  }));
  const rest = topics.filter((topic) => !GROUP_BY_TOPIC.has(topic.id)).map((topic) => ({ value: topic.id, label: topic.title }));
  if (rest.length) groups.push({ label: locale === "vi" ? "Khác" : "Other", options: rest });
  return groups.filter((group) => group.options.length > 0);
}
