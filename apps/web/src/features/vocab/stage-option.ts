// Một chặng trong bộ lọc: id, tên, màu chặng (cùng màu ô vuông trên card bài viết). "other" = bài ngoài lộ trình.
export type StageOption = { id: string; label: string; color: string };
export const OTHER_STAGE = "other";

export function stagesOf(entry: { stages: string[] }) {
  return entry.stages.length ? entry.stages : [OTHER_STAGE];
}
