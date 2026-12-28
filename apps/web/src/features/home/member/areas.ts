import { coverOfGroup } from "@/features/interview/group-cover";
import type { CoverId } from "@/features/notebook/notebook-cover";
import type { TaskSource } from "../today-task";

// Màu của nhóm lấy từ coverOfGroup.
export type TopicArea = { id: string; title: string; href: string; topics: { id: string; title: string }[]; total: number; packed: string };

const SOURCE_AREAS: Record<Exclude<TaskSource, "post">, string> = { code: "java", sql: "database", simulation: "distributed", lab: "oop" };

export const areaLook = (id = "java"): { cover: CoverId } => ({ cover: coverOfGroup(id) });
export const sourceLook = (source: TaskSource): { cover: CoverId } => (source === "post" ? { cover: coverOfGroup("devops-security") } : areaLook(SOURCE_AREAS[source]));
export const areaOfTopic = (areas: readonly TopicArea[], topic: string) => areas.find((area) => area.topics.some((item) => item.id === topic));
