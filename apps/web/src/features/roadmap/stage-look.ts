import type { TopicArtId } from "@/features/interview/topic-art";
import type { CoverId } from "@/features/notebook/notebook-cover";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";

// Màu (bìa Sổ tay, data-nb-book) và hình của tám chặng lộ trình: mỗi chặng một màu, không chặng nào trùng. Lộ trình và Bài viết dùng chung.
export type StageLook = { cover: CoverId; art: TopicArtId };
const LOOKS: Record<string, StageLook> = {
  "java-basics": { cover: "java-core", art: "java" },
  dsa: { cover: "automation-testing", art: "dsa" },
  "advanced-java": { cover: "java-concurrency", art: "threads" },
  database: { cover: "database", art: "database" },
  spring: { cover: "spring", art: "spring" },
  production: { cover: "docker-devops", art: "devops" },
  "system-design": { cover: "system-design", art: "distributed" },
  "senior-skills": { cover: "all", art: "talk" },
};
const OTHER: StageLook = { cover: "all", art: "post" };

export const stageLook = (stageId: string | undefined): StageLook => (stageId && LOOKS[stageId]) || OTHER;
