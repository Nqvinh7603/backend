import type { CoverId } from "@/features/notebook/notebook-cover";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";

// Màu (bìa Sổ tay, data-nb-book) của tám chặng lộ trình: mỗi chặng một màu, không chặng nào trùng. Lộ trình và Bài viết dùng chung.
export type StageLook = { cover: CoverId };
const LOOKS: Record<string, StageLook> = {
  "java-basics": { cover: "java-core" },
  dsa: { cover: "automation-testing" },
  "advanced-java": { cover: "java-concurrency" },
  database: { cover: "database" },
  spring: { cover: "spring" },
  production: { cover: "docker-devops" },
  "system-design": { cover: "system-design" },
  "senior-skills": { cover: "all" },
  // Sáu chặng học từ số 0 (src/data/learn.ts).
  "java-co-ban": { cover: "java-core" },
  oop: { cover: "java-concurrency" },
  "sql-va-git": { cover: "database" },
  "web-spring": { cover: "spring" },
  "len-mang": { cover: "docker-devops" },
  "phong-van": { cover: "all" },
};
const OTHER: StageLook = { cover: "all" };

export const stageLook = (stageId: string | undefined): StageLook => (stageId && LOOKS[stageId]) || OTHER;
