import type { CoverId } from "@/features/notebook/notebook-cover";
import { coverOfGroup } from "./group-cover";
import { groupOfTopic } from "./groups";
import type { TopicArtId } from "./topic-art";

const ARTS: Record<string, TopicArtId> = { java: "java", oop: "oop", spring: "spring", qa: "qa", database: "database", distributed: "distributed", "devops-security": "devops", "ai-soft-skills": "ai" };

// Màu và hình của một chủ đề phỏng vấn, theo nhóm của nó.
export function groupLook(topic: string): { cover: CoverId; art: TopicArtId } {
  const id = groupOfTopic(topic)?.id ?? "";
  return { cover: coverOfGroup(id), art: ARTS[id] ?? "post" };
}
