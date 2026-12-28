import type { CoverId } from "@/features/notebook/notebook-cover";
import type { TopicArtId } from "./topic-art";
import "@/features/notebook/book-colors.css";

// Màu của tám nhóm chủ đề (22/12/2026: "nhìn nhạt quá"): mỗi nhóm mượn trọn bảng màu của một bìa sổ tay. Gắn
// data-nb-book={coverOfGroup(id)} lên thẻ rồi dùng --nb-c (nền đặc, chữ trắng), --nb-deep, --nb-light, --nb-pale, --nb-cream, --nb-tint.
// Một nguồn duy nhất cho trang chủ khách, trang chủ thành viên và trang Phỏng vấn; đừng chép mã màu ra chỗ khác.
export const GROUP_COVERS: Record<string, CoverId> = {
  java: "java-core",
  oop: "java-concurrency",
  spring: "spring",
  qa: "automation-testing",
  database: "database",
  distributed: "system-design",
  "devops-security": "docker-devops",
  "ai-soft-skills": "all",
};

export const coverOfGroup = (groupId: string): CoverId => GROUP_COVERS[groupId] ?? "all";

const GROUP_ARTS: Record<string, TopicArtId> = { java: "java", oop: "oop", spring: "spring", qa: "qa", database: "database", distributed: "distributed", "devops-security": "devops", "ai-soft-skills": "ai" };

export const artOfGroup = (groupId: string): TopicArtId => GROUP_ARTS[groupId] ?? "post";
