import { coverOfGroup } from "@/features/interview/group-cover";
import { artOfGroup, type TopicArtId } from "@/features/interview/topic-art";
import type { CoverId } from "@/features/notebook/notebook-cover";
import type { TaskSource } from "../today-task";

// Màu của nhóm lấy từ coverOfGroup; ở đây chỉ thêm hình của từng phần.
export type TopicArea = { id: string; title: string; href: string; topics: { id: string; title: string }[]; total: number; packed: string };
type Look = { cover: CoverId; art: TopicArtId };

const SOURCE_AREAS: Record<Exclude<TaskSource, "post">, string> = { code: "java", sql: "database", simulation: "distributed", lab: "oop" };

export const areaLook = (id = "java"): Look => ({ cover: coverOfGroup(id), art: artOfGroup(id) });
export const sourceLook = (source: TaskSource): Look => (source === "post" ? { cover: coverOfGroup("devops-security"), art: "post" } : areaLook(SOURCE_AREAS[source]));
export const areaOfTopic = (areas: readonly TopicArea[], topic: string) => areas.find((area) => area.topics.some((item) => item.id === topic));
