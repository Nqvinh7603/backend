import { coverOfGroup } from "@/features/interview/group-cover";
import type { CoverId } from "@/features/notebook/notebook-cover";
import type { TaskSource } from "../today-task";
import type { PartArt } from "./part-art";

// Màu của nhóm lấy từ coverOfGroup; ở đây chỉ thêm hình của từng phần.
export type TopicArea = { id: string; title: string; href: string; topics: { id: string; title: string }[]; total: number; packed: string };
type Look = { cover: CoverId; art: PartArt };

const ARTS: Record<string, PartArt> = { java: "java", oop: "oop", spring: "spring", qa: "qa", database: "database", distributed: "distributed", "devops-security": "devops", "ai-soft-skills": "ai" };
const SOURCE_AREAS: Record<Exclude<TaskSource, "post">, string> = { code: "java", sql: "database", simulation: "distributed", lab: "oop" };

export const areaLook = (id = "java"): Look => ({ cover: coverOfGroup(id), art: ARTS[id] ?? "java" });
export const sourceLook = (source: TaskSource): Look => (source === "post" ? { cover: coverOfGroup("devops-security"), art: "post" } : areaLook(SOURCE_AREAS[source]));
export const areaOfTopic = (areas: readonly TopicArea[], topic: string) => areas.find((area) => area.topics.some((item) => item.id === topic));
