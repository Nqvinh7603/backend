// Bài tập chạy được (Luyện code): phần công khai đọc lúc build từ apps/api/src/main/resources/exercises (định dạng ở
// README.md trong thư mục đó). Lời giải và test ẩn không bao giờ được đọc ở đây.
export const KINDS = ["write", "fix-ai"] as const;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const ACCESS = ["free", "pro", "pro_only"] as const;

export type ExerciseKind = (typeof KINDS)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type ExerciseAccess = (typeof ACCESS)[number];

export type PracticeExercise = {
  slug: string;
  title: string;
  kind: ExerciseKind;
  difficulty: Difficulty;
  minutes: number;
  topic: string;
  access: ExerciseAccess;
  lab: string | null;
  order: number;
  statement: string;
  aiClaim: string | null;
};

// Bài trong danh sách (không kèm đề): đủ để lọc và vẽ một dòng.
export type PracticeSummary = Omit<PracticeExercise, "statement" | "aiClaim">;
