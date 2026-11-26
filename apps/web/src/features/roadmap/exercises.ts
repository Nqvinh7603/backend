import { stageOfPost } from "./stages";

// Bài tập MiniWallet (khối "Tự tay làm" trong bài, src/data/project.ts) theo chặng lộ trình.
// Mỗi bài tập nằm trong một bài viết, nên nó thuộc chặng đầu tiên chứa bài viết đó: không có bảng nối tay để lệch.
// Bài viết ngoài lộ trình thì bài tập không gắn vào chặng nào; chặng không có bài tập thì không hiện dòng này.
export type StageExercise = { slug: string; number: number; title: string };

export function exercisesByStage<T extends StageExercise>(labs: T[]): Map<string, T[]> {
  const byStage = new Map<string, T[]>();
  for (const lab of labs) {
    const stage = stageOfPost(lab.slug);
    if (!stage) continue;
    byStage.set(stage.id, [...(byStage.get(stage.id) ?? []), lab]);
  }
  for (const list of byStage.values()) list.sort((a, b) => a.number - b.number);
  return byStage;
}
