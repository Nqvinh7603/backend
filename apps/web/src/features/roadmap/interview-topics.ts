// Chủ đề câu hỏi phỏng vấn (src/content/interview/<lang>/<chủ đề>) để luyện sau mỗi chặng.
export const STAGE_INTERVIEW_TOPICS: Record<string, string[]> = {
  "java-basics": ["java-core", "oop-design"],
  dsa: ["collections-dsa"],
  "advanced-java": ["concurrency", "jvm"],
  database: ["sql-queries", "data-modeling", "transactions", "jpa-hibernate", "caching-redis"],
  spring: ["spring-boot", "web-api", "security", "testing"],
  production: ["devops"],
  "system-design": ["system-design", "messaging-kafka", "microservices", "ai-llm"],
  "senior-skills": ["behavioral"],
};
