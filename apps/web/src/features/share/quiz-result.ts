import { INTERVIEW_GROUPS } from "@/features/interview/groups";

// Kết quả trắc nghiệm trong URL chia sẻ: /share/quiz/<đúng>-<tổng>-<nhóm>/ (nhóm: id trong groups.ts hoặc "all").
// Chỉ nhận số và id có thật, nên link chia sẻ không chở được chữ tuỳ ý lên ảnh og:image hay trang.
export type QuizResult = { right: number; total: number; area: string };

const MAX_TOTAL = 1000;

export function formatQuizResult({ right, total, area }: QuizResult) {
  return `${right}-${total}-${area}`;
}

export function parseQuizResult(value: string): QuizResult | null {
  const match = /^(\d{1,4})-(\d{1,4})-([a-z-]{2,30})$/.exec(value);
  if (!match) return null;
  const right = Number(match[1]);
  const total = Number(match[2]);
  const area = match[3];
  if (total < 1 || total > MAX_TOTAL || right > total) return null;
  if (area !== "all" && !INTERVIEW_GROUPS.some((group) => group.id === area)) return null;
  return { right, total, area };
}
