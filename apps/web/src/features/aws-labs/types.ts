// /api/aws-labs (Spring Boot): mỗi chữ hiển thị có cả vi và en.
export type Text = { vi: string; en: string };
export type LabMode = "CLI" | "TERRAFORM";

export type AwsLabListItem = { slug: string; order: number; mode: LabMode; access: "FREE" | "PRO"; level: "junior" | "mid" | "senior"; minutes: number; title: Text; summary: Text; locked: boolean; runs: number; passed: boolean; lastAt?: string | null };

export type AwsCheck = { id: string; title: Text; explain: Text };
export type CheckResult = { id: string; passed: boolean; found?: string | null };
export type AwsResult = { passed: boolean; checks: CheckResult[]; scriptExit: number; timedOut: boolean; outputExceeded: boolean; output: string; bootMs: number; scriptMs: number };

// phase: QUEUED (position, etaSeconds) | RUNNING | DONE (result) | FAILED (error).
export type RunPhase = "QUEUED" | "RUNNING" | "DONE" | "FAILED";
export type AwsRun = { id: string; lab: string; phase: RunPhase; position: number; etaSeconds: number; result?: AwsResult | null; error?: string | null; solutionUnlocked: boolean };

export type AwsLabDetail = {
  slug: string;
  order: number;
  mode: LabMode;
  access: "FREE" | "PRO";
  level: "junior" | "mid" | "senior";
  minutes: number;
  title: Text;
  summary: Text;
  // null khi bài khoá (cần Pro): API chỉ gửi tên, tóm tắt và số phút.
  task: Text | null;
  hints: Text[];
  // Chỉ có khi đã qua bài.
  takeaway?: Text | null;
  starter: string;
  checks: AwsCheck[];
  locked: boolean;
  passed: boolean;
  lastScript?: string | null;
  lastRun?: AwsRun | null;
};
