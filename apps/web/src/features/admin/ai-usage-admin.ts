// Ai dùng AI (13/12/2026, chủ dự án: "rõ mỗi lượt dùng là của thành viên nào"): phần thuần, có test, của hai bảng trên trang
// Chi phí AI chấm: Phiên phỏng vấn (GET /api/admin/ai-interview/sessions) và Theo thành viên (…/members). Bộ lọc trong URL:
// ?view=sessions|members, ?q=, ?tier=, ?from=&to=, ?status= (phiên), ?sort= (thành viên), ?page=&size=, ?session=<id>.
// Hỏi Otto chỉ có số đếm và chi phí theo thành viên; chữ câu hỏi giữ ẩn danh (chính sách quyền riêng tư).
import { readEnum } from "@/lib/url-state";
import { PAGE_DEFAULTS, pagingQuery, readPaging, type Paging } from "./table-state";

type Params = { get(name: string): string | null };

export type AiTier = "FREE" | "PRO" | "MAX";
export type AiSessionStatus = "IN_PROGRESS" | "FINISHED" | "DELETED";

export type AiSessionRow = {
  id: number;
  userId: number;
  email: string;
  name?: string | null;
  tier: AiTier;
  lang: string;
  level?: string | null;
  topic?: string | null;
  createdAt: string;
  finishedAt?: string | null;
  status: AiSessionStatus;
  questions?: number | null;
  answered: number;
  average?: number | null;
  costUsd: number;
  calls: number;
};
export type AiSessionPage = { items: AiSessionRow[]; total: number };

export type AiGrade = { score: number; passed: boolean; covered: string[]; missing: string[]; mistakes: string[]; betterAnswer: string; followUp: string };
export type AiCall = { id: number; kind: "ANSWER" | "FOLLOW"; outcome: string; model: string; inputTokens: number; outputTokens: number; cacheWriteTokens: number; cacheReadTokens: number; costUsd: number; createdAt: string };
export type AiItem = { position: number; slug: string; topic: string; title: string; answer?: string | null; grade?: AiGrade | null; followAnswer?: string | null; followGrade?: AiGrade | null; answeredAt?: string | null; calls: AiCall[] };
export type AiSessionDetail = { session: AiSessionRow; items: AiItem[]; calls: { position?: number | null; call: AiCall }[] };

export type AiMemberRow = {
  userId: number;
  email: string;
  name?: string | null;
  tier?: AiTier | null;
  answersToday: number;
  answers7d: number;
  answers30d: number;
  ottoToday: number;
  otto7d: number;
  otto30d: number;
  costUsd: number;
  interviewCostUsd: number;
  ottoCostUsd: number;
  lastUsedAt?: string | null;
};
export type AiMemberPage = { items: AiMemberRow[]; total: number; from: string; to: string };

export const AI_VIEWS = ["sessions", "members"] as const;
export type AiView = (typeof AI_VIEWS)[number];
export const AI_TIER_FILTERS = ["all", "FREE", "PRO", "MAX"] as const;
export type AiTierFilter = (typeof AI_TIER_FILTERS)[number];
export const AI_STATUS_FILTERS = ["all", "IN_PROGRESS", "FINISHED", "DELETED"] as const;
export type AiStatusFilter = (typeof AI_STATUS_FILTERS)[number];
export const AI_SORTS = ["cost", "recent"] as const;
export type AiSort = (typeof AI_SORTS)[number];
export const AI_DEFAULTS = { view: "sessions", tier: "all", status: "all", sort: "cost", ...PAGE_DEFAULTS };

export type AiUsageView = { view: AiView; query: string; tier: AiTierFilter; status: AiStatusFilter; sort: AiSort; from: string; to: string; paging: Paging };

const readDay = (params: Params, key: string) => {
  const value = params.get(key) ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";
};

export function readAiUsageView(params: Params): AiUsageView {
  return {
    view: readEnum(params, "view", AI_VIEWS, "sessions"),
    query: params.get("q") ?? "",
    tier: readEnum(params, "tier", AI_TIER_FILTERS, "all"),
    status: readEnum(params, "status", AI_STATUS_FILTERS, "all"),
    sort: readEnum(params, "sort", AI_SORTS, "cost"),
    from: readDay(params, "from"),
    to: readDay(params, "to"),
    paging: readPaging(params),
  };
}

function common(view: AiUsageView): URLSearchParams {
  const request = new URLSearchParams(pagingQuery(view.paging));
  if (view.query.trim()) request.set("q", view.query.trim());
  if (view.tier !== "all") request.set("tier", view.tier);
  if (view.from) request.set("from", view.from);
  if (view.to) request.set("to", view.to);
  return request;
}

// URL API của bảng Phiên phỏng vấn (page 0-based, "Tất cả" = một lô 1000 dòng).
export function aiSessionsPath(view: AiUsageView): string {
  const request = common(view);
  if (view.status !== "all") request.set("status", view.status);
  return `/admin/ai-interview/sessions?${request}`;
}

// URL API của bảng Theo thành viên (khoảng ngày trống = 30 ngày gần nhất, API tính).
export function aiMembersPath(view: AiUsageView): string {
  const request = common(view);
  if (view.sort !== "cost") request.set("sort", view.sort);
  return `/admin/ai-interview/members?${request}`;
}

export function hasAiFilters(view: AiUsageView): boolean {
  return Boolean(view.query.trim() || view.from || view.to) || view.tier !== "all" || (view.view === "sessions" && view.status !== "all");
}

// ?session=<id> → số nguyên dương; thiếu hay lạ thì null.
export function readSessionParam(params: Params): number | null {
  const raw = params.get("session");
  if (!raw || !/^\d{1,18}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Tỷ giá ước lượng để đọc nhanh chi phí bằng tiền Việt (không dùng cho kế toán): 1 USD ≈ 26.000 ₫.
export const VND_PER_USD = 26_000;

export function usd(value: number | null | undefined, digits = 3): string {
  return `$${Number(value ?? 0).toFixed(digits)}`;
}

// ≈ VND làm tròn tới 10 ₫ (chi phí một lượt chỉ vài trăm đồng); dưới 10 ₫ mà khác 0 thì "<10 ₫".
export function vnd(valueUsd: number | null | undefined, locale: "vi" | "en"): string {
  const amount = Number(valueUsd ?? 0) * VND_PER_USD;
  if (amount > 0 && amount < 10) return "<10 ₫";
  return `${(Math.round(amount / 10) * 10).toLocaleString(locale === "vi" ? "vi-VN" : "en-US")} ₫`;
}

// Câu đã trả lời / tổng câu ("1/2"); phiên đã xoá không còn tổng câu: chỉ số câu đã chấm.
export function answeredLabel(row: Pick<AiSessionRow, "answered" | "questions">): string {
  return row.questions == null ? String(row.answered) : `${row.answered}/${row.questions}`;
}

export function tokensLabel(call: Pick<AiCall, "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheWriteTokens">, locale: "vi" | "en"): string {
  const n = (value: number) => value.toLocaleString("en-US");
  const vi = locale === "vi";
  const parts = [`${vi ? "vào" : "in"} ${n(call.inputTokens)}`, `${vi ? "ra" : "out"} ${n(call.outputTokens)}`];
  if (call.cacheReadTokens) parts.push(`${vi ? "cache đọc" : "cache read"} ${n(call.cacheReadTokens)}`);
  if (call.cacheWriteTokens) parts.push(`${vi ? "cache ghi" : "cache write"} ${n(call.cacheWriteTokens)}`);
  return parts.join(" · ");
}
