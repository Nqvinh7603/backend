// Kiểu dữ liệu của /api/review-pr (API: apps/api …/reviewpr/web/ReviewPrController.java). Bài nằm trong jar của API
// (apps/api/src/main/resources/review-pr, định dạng ở ReviewPrCatalog); trang tải bằng phiên của người xem.
// Trước khi nộp, API không gửi lỗi nào (kể cả số lượng); đáp án chỉ có trong kết quả chấm.
export type Localized = { vi: string; en: string };
export type ReviewLevel = "JUNIOR" | "MID" | "SENIOR";
export type ReviewCategory = "BUG" | "SECURITY" | "PERFORMANCE" | "DESIGN";
// Một nhận xét phủ tối đa 5 dòng (API: ReviewGrader.MAX_MARK_LINES).
export const MAX_MARK_LINES = 5;
export const REVIEW_CATEGORIES: ReviewCategory[] = ["BUG", "SECURITY", "PERFORMANCE", "DESIGN"];

export type ReviewListItem = { slug: string; order: number; level: ReviewLevel; topic: string; minutes: number; title: Localized; files: number; attempts: number; best: number; lastAt?: string | null };

export type DiffLine = { kind: "CONTEXT" | "ADD" | "DEL" | "GAP"; oldLine?: number | null; newLine?: number | null; text: string; skipped?: number | null };
export type ReviewFile = { path: string; language: string; added: boolean; additions: number; deletions: number; lineCount: number; lines: DiffLine[] };
export type PullRequest = { number: number; branch: string; base: string; author: string; commit: string; body: Localized };
export type ReviewExercise = { slug: string; level: ReviewLevel; topic: string; minutes: number; title: Localized; pr: PullRequest; files: ReviewFile[]; attempts: number; best: number };

// Một nhận xét của người học: các dòng from..to (bản mới) của một file.
export type Mark = { id: string; file: string; from: number; to: number; category: ReviewCategory; note: string };

export type IssueStatus = "FOUND" | "PARTIAL" | "MISSED";
export type MarkVerdict = "HIT" | "PARTIAL" | "DUPLICATE" | "FALSE_POSITIVE";
export type IssueLocation = { file: string; from: number; to: number };
export type GradedIssue = {
  id: string;
  category: ReviewCategory;
  categories: ReviewCategory[];
  status: IssueStatus;
  mark?: number | null;
  yourCategory?: ReviewCategory | null;
  locations: IssueLocation[];
  title: Localized;
  explanation: Localized;
  fixFile: string;
  fix: string;
  related: { ref: string; title: Localized }[];
};
export type GradedReview = { score: number; found: number; partial: number; missed: number; falsePositives: number; attempts: number; best: number; issues: GradedIssue[]; marks: { index: number; verdict: MarkVerdict; issueId?: string | null }[] };
