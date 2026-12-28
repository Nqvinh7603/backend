import type { CoverId } from "@/features/notebook/notebook-cover";
import { coverOfGroup } from "./group-cover";
import { groupOfTopic } from "./groups";

// Màu của một chủ đề phỏng vấn, theo nhóm của nó.
export function groupLook(topic: string): { cover: CoverId } {
  const id = groupOfTopic(topic)?.id ?? "";
  return { cover: coverOfGroup(id) };
}
