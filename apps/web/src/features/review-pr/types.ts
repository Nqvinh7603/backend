// Kiểu dữ liệu của /api/review-pr (API: apps/api …/reviewpr/web/ReviewPrController.java). Bài nằm trong jar của API
// (apps/api/src/main/resources/review-pr, định dạng ở ReviewPrCatalog); trang tải bằng phiên của người xem.
// Trước khi nộp, API không gửi lỗi nào (kể cả số lượng, mức độ, bài review mẫu); đáp án chỉ có trong kết quả chấm.
export type Localized = { vi: string; en: string };
export type ReviewLevel = "JUNIOR" | "MID" | "SENIOR";
// NIT: góp ý nhỏ, không chặn merge. Không bao giờ là đáp án của lỗi đã cài và không bị tính báo nhầm (ReviewGrader).
export type ReviewCategory = "BUG" | "SECURITY" | "PERFORMANCE" | "DESIGN" | "NIT";
export type Severity = "HIGH" | "MEDIUM" | "LOW";
export type ReviewDecision = "APPROVE" | "REQUEST_CHANGES";
// Một nhận xét phủ tối đa 5 dòng (API: ReviewGrader.MAX_MARK_LINES); tóm tắt review tối đa 2000 ký tự.
export const MAX_MARK_LINES = 5;
export const MAX_NOTE = 280;
export const MAX_SUMMARY = 2000;
export const REVIEW_CATEGORIES: ReviewCategory[] = ["BUG", "SECURITY", "PERFORMANCE", "DESIGN", "NIT"];

export type ReviewListItem = { slug: string; order: number; level: ReviewLevel; topic: string; minutes: number; title: Localized; files: number; attempts: number; best: number; lastAt?: string | null };

export type DiffLine = { kind: "CONTEXT" | "ADD" | "DEL" | "GAP"; oldLine?: number | null; newLine?: number | null; text: string; skipped?: number | null };
export type ReviewFile = { path: string; language: string; added: boolean; additions: number; deletions: number; lineCount: number; lines: DiffLine[] };
export type PullRequest = { number: number; branch: string; base: string; author: string; commit: string; body: Localized };
export type ReviewExercise = { slug: string; level: ReviewLevel; topic: string; minutes: number; title: Localized; pr: PullRequest; files: ReviewFile[]; attempts: number; best: number };

// Một nhận xét của người học: các dòng from..to (bản mới) của một file.
export type Mark = { id: string; file: string; from: number; to: number; category: ReviewCategory; note: string };

export type IssueStatus = "FOUND" | "PARTIAL" | "MISSED";
export type MarkVerdict = "HIT" | "PARTIAL" | "DUPLICATE" | "FALSE_POSITIVE" | "NIT";
export type IssueLocation = { file: string; from: number; to: number };
export type GradedIssue = {
  id: string;
  category: ReviewCategory;
  categories: ReviewCategory[];
  severity: Severity;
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
export type GradedReview = {
  score: number;
  found: number;
  partial: number;
  missed: number;
  falsePositives: number;
  attempts: number;
  best: number;
  issues: GradedIssue[];
  // why: báo nhầm vào chỗ hay bị nghi thì có lý do vì sao đoạn đó đúng.
  marks: { index: number; verdict: MarkVerdict; issueId?: string | null; why?: Localized | null }[];
  // Quyết định của người học; expectedDecision = REQUEST_CHANGES khi PR có lỗi HIGH (duyệt PR đó bị trừ decisionPenalty).
  decision?: ReviewDecision | null;
  expectedDecision?: ReviewDecision | null;
  decisionPenalty: number;
  seniorReview: Localized;
};
