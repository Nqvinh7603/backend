// Quản trị › Nội dung › Góp ý & báo lỗi (12/12/2026): phần thuần, có test. Bộ lọc trong URL (?q=&status=&kind=&page=&size=),
// mở ngăn chi tiết bằng ?report=<id>, dựng request GET /api/admin/bug-reports.
import { readEnum } from "@/lib/url-state";
import { pagingQuery, PAGE_DEFAULTS, readPaging, type Paging } from "./table-state";

type Params = { get(name: string): string | null };

export const REPORT_STATUSES = ["NEW", "IN_PROGRESS", "FIXED", "IGNORED"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
// MENTOR: đăng ký nói chuyện về Mentor 1:1 (features/mentor/request.ts), 23/12/2026.
export const REPORT_KINDS = ["FEEDBACK", "BUG", "MENTOR"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export type BugReport = {
  id: number;
  kind: ReportKind;
  status: ReportStatus;
  message: string;
  expected?: string | null;
  steps?: string | null;
  email?: string | null;
  userId?: number | null;
  userName?: string | null;
  userEmail?: string | null;
  pageUrl?: string | null;
  locale?: string | null;
  viewport?: string | null;
  userAgent?: string | null;
  appVersion?: string | null;
  consoleErrors: string[];
  hasScreenshot: boolean;
  adminNote?: string | null;
  handledBy?: number | null;
  handledAt?: string | null;
  createdAt: string;
};
export type BugReportPage = { items: BugReport[]; page: number; size: number; total: number };

export const FEEDBACK_DEFAULTS = { status: "all", kind: "all", ...PAGE_DEFAULTS };

export type FeedbackView = { query: string; status: ReportStatus | "all"; kind: ReportKind | "all"; paging: Paging };

export function readFeedbackView(params: Params): FeedbackView {
  return {
    query: params.get("q") ?? "",
    status: readEnum(params, "status", ["all", ...REPORT_STATUSES], "all"),
    kind: readEnum(params, "kind", ["all", ...REPORT_KINDS], "all"),
    paging: readPaging(params),
  };
}

export function feedbackPath(view: FeedbackView): string {
  const request = new URLSearchParams(pagingQuery(view.paging));
  if (view.query.trim()) request.set("q", view.query.trim());
  if (view.status !== "all") request.set("status", view.status);
  if (view.kind !== "all") request.set("kind", view.kind);
  return `/admin/bug-reports?${request}`;
}

export function hasFeedbackFilters(view: FeedbackView): boolean {
  return Boolean(view.query.trim()) || view.status !== "all" || view.kind !== "all";
}

export function readReportParam(params: Params): number | null {
  const raw = params.get("report");
  if (!raw || !/^\d{1,18}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Câu đầu của nội dung cho cột bảng (một dòng, tối đa `max` ký tự).
export function excerpt(text: string, max = 120): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}
