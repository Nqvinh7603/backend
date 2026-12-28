// Khu vực xếp theo thứ tự đi trên roadmap Junior → Senior.
export const AREAS = [
  "java-core",
  "oop-design",
  "dsa",
  "database",
  "api-web",
  "spring",
  "concurrency",
  "devops-tooling",
  "messaging",
  "system-design",
  "security",
  "work",
] as const;

export type Area = (typeof AREAS)[number];

export const areaNames: Record<Area, { vi: string; en: string }> = {
  "java-core": { vi: "Java Core", en: "Java Core" },
  "oop-design": { vi: "OOP & Thiết kế", en: "OOP & Design" },
  dsa: { vi: "Cấu trúc dữ liệu & Thuật toán", en: "Data Structures & Algorithms" },
  database: { vi: "Database & ORM", en: "Database & ORM" },
  "api-web": { vi: "Web & API", en: "Web & API" },
  spring: { vi: "Spring", en: "Spring" },
  concurrency: { vi: "Concurrency", en: "Concurrency" },
  "devops-tooling": { vi: "Git, DevOps & Tooling", en: "Git, DevOps & Tooling" },
  messaging: { vi: "Message Broker", en: "Messaging" },
  "system-design": { vi: "System Design", en: "System Design" },
  security: { vi: "Security", en: "Security" },
  work: { vi: "Đi làm", en: "At work" },
};
