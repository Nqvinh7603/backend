// Kiểu dữ liệu của /api/ai-interview/** và phép tính thuần cho màn tổng kết.
export type Grade = { score: number; passed: boolean; covered: string[]; missing: string[]; mistakes: string[]; betterAnswer: string; followUp?: string | null };
export type Item = { position: number; slug: string; topic: string; title: string; answer?: string | null; grade?: Grade | null; followAnswer?: string | null; followGrade?: Grade | null };
export type Session = { id: string; lang: string; level?: string | null; topic?: string | null; tier: string; createdAt: string; finishedAt?: string | null; items: Item[] };
export type Status = { configured: boolean; paused: boolean; tier: "FREE" | "PRO" | "MAX"; answersUsed: number; answersLimit: number; questions: number; maxAnswerChars: number };
export type HistoryRow = { id: string; level?: string | null; topic?: string | null; createdAt: string; finishedAt?: string | null; questions: number; answered: number; average: number };

// Chủ đề nên ôn: điểm trung bình dưới 7 (ngưỡng "đạt"), thấp nhất trước, tối đa 3.
export function weakestTopics(items: Item[], limit = 3): string[] {
  const byTopic = new Map<string, number[]>();
  for (const item of items) {
    if (!item.grade) continue;
    byTopic.set(item.topic, [...(byTopic.get(item.topic) ?? []), item.grade.score]);
  }
  return [...byTopic.entries()]
    .map(([topic, scores]) => ({ topic, avg: scores.reduce((a, b) => a + b, 0) / scores.length }))
    .filter((row) => row.avg < 7)
    .sort((a, b) => a.avg - b.avg || a.topic.localeCompare(b.topic))
    .slice(0, limit)
    .map((row) => row.topic);
}
