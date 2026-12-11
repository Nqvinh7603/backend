// Phần thuần của mục Kiểm tra trình độ trong quản trị (11/12/2026): kiểu dữ liệu của /api/admin/level-test/*, đọc bộ lọc
// trong URL, dựng URL gọi API, khoảng ngày (7 / 30 ngày / tất cả, giờ Việt Nam) và đổi câu trả lời về thứ tự đã hiện.
import { readEnum } from "@/lib/url-state";
import { lastDays } from "./funnel";
import { PAGE_DEFAULTS, pagingQuery, readPaging, type Paging } from "./table-state";

type Params = { get(name: string): string | null };

export type LtSignals = { focusLosses: number; fullscreenExits: number; pasteAttempts: number; maxInsert: number };
// tier: gói lúc bắt đầu bài (Max chạy như pro). level / mcqLevel: junior | middle | senior.
export type LtRow = {
  id: number;
  publicId: string;
  userId: number;
  email: string;
  name: string | null;
  tier: string;
  status: "mcq" | "coding" | "done";
  startedAt: string;
  mcqFinishedAt: string | null;
  finishedAt: string | null;
  seconds: number | null;
  total: number;
  mcqCorrect: number | null;
  mcqScore: number | null;
  mcqLevel: string | null;
  score: number | null;
  level: string | null;
  codeProblem: string | null;
  codePassed: number | null;
  codeTotal: number | null;
  codeScore: number | null;
  verified: boolean;
  flags: string[];
  signals: LtSignals;
};
export type LtPage = { items: LtRow[]; next: string | null; total: number };
export type LtSummary = {
  from: string | null;
  to: string | null;
  started: number;
  finished: number;
  finishRate: number;
  members: number;
  averageScore: number | null;
  levels: { junior: number; middle: number; senior: number };
  code: { attempts: number; submitted: number; allPassed: number; passRate: number; averageScore: number | null };
  conversion: { firstFinishers: number; buyers: number; rate: number };
};
export type LtTopic = { topic: string; area: string; answers: number; correct: number; percent: number; averageMillis: number | null };
// answer / pick: vị trí gốc của lựa chọn; options[k] = vị trí gốc hiện ở ô k. Route web thêm chữ câu hỏi (title, question,
// texts theo thứ tự đã hiện) khi tìm được câu trong nội dung.
export type LtQuestion = {
  position: number;
  slug: string;
  topic: string;
  area: string;
  level: string;
  answer: number;
  pick: number | null;
  options: number[];
  correct: boolean | null;
  timedOut: boolean;
  servedAt: string | null;
  answeredAt: string | null;
  millis: number | null;
  title?: string;
  question?: string;
  texts?: string[];
};
export type LtTopicScore = { topic: string; area: string; correct: number; total: number; percent: number };
export type LtCode = { problem: string; startedAt: string | null; passed: number | null; total: number | null; score: number | null; submissions: number; source: string | null };
export type LtMoment = { kind: "started" | "mcqFinished" | "codeStarted" | "finished" | "shared"; at: string };
export type LtPrizeWon = { id: number; weekStart: string; rank: number; revokedAt: string | null; revokeReason: string | null };
export type LtDetail = { attempt: LtRow; lang: string; topics: LtTopicScore[]; questions: LtQuestion[]; code: LtCode | null; timeline: LtMoment[]; prizes: LtPrizeWon[] };

// --- Tổng quan: ?range=7d|30d|all (mặc định 30 ngày)

export const LT_RANGES = ["7d", "30d", "all"] as const;
export type LtRange = (typeof LT_RANGES)[number];
export const LT_OVERVIEW_DEFAULTS = { range: "30d" };

export function readRange(params: Params): LtRange {
  return readEnum(params, "range", LT_RANGES, "30d");
}

// Khoảng ngày (giờ Việt Nam, tính cả hai đầu) của một lựa chọn; "all" = không giới hạn.
export function rangeDays(range: LtRange, today: string): { from: string; to: string } | null {
  if (range === "all") return null;
  const days = lastDays(today, range === "7d" ? 7 : 30);
  return { from: days[0], to: days[days.length - 1] };
}

export function rangeQuery(range: LtRange, today: string): string {
  const days = rangeDays(range, today);
  return days ? `?${new URLSearchParams(days)}` : "";
}

// --- Bài làm: ?q=&level=&verified=&flagged=&tier=&status=&from=&to=&page=&size=&attempt=

export const LT_LEVELS = ["all", "junior", "middle", "senior"] as const;
export const LT_YES_NO = ["all", "yes", "no"] as const;
export const LT_TIERS = ["all", "free", "pro"] as const;
export const LT_STATUSES = ["all", "mcq", "coding", "done"] as const;
export type LtLevelFilter = (typeof LT_LEVELS)[number];
export type LtYesNo = (typeof LT_YES_NO)[number];
export type LtTierFilter = (typeof LT_TIERS)[number];
export type LtStatusFilter = (typeof LT_STATUSES)[number];
export const LT_ATTEMPTS_DEFAULTS = { level: "all", verified: "all", flagged: "all", tier: "all", status: "all", ...PAGE_DEFAULTS };

export type LtAttemptsView = { query: string; level: LtLevelFilter; verified: LtYesNo; flagged: LtYesNo; tier: LtTierFilter; status: LtStatusFilter; from: string; to: string; paging: Paging };

const readDay = (params: Params, key: string) => {
  const value = params.get(key) ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";
};

export function readAttemptsView(params: Params): LtAttemptsView {
  return {
    query: params.get("q") ?? "",
    level: readEnum(params, "level", LT_LEVELS, "all"),
    verified: readEnum(params, "verified", LT_YES_NO, "all"),
    flagged: readEnum(params, "flagged", LT_YES_NO, "all"),
    tier: readEnum(params, "tier", LT_TIERS, "all"),
    status: readEnum(params, "status", LT_STATUSES, "all"),
    from: readDay(params, "from"),
    to: readDay(params, "to"),
    paging: readPaging(params),
  };
}

// URL của GET /api/admin/level-test/attempts cho trang đang xem (page 0-based, "Tất cả" = một lô 1000 dòng).
export function attemptsPath(view: LtAttemptsView): string {
  const request = new URLSearchParams(pagingQuery(view.paging));
  if (view.query.trim()) request.set("q", view.query.trim());
  if (view.level !== "all") request.set("level", view.level);
  if (view.verified !== "all") request.set("verified", view.verified);
  if (view.flagged !== "all") request.set("flagged", view.flagged === "yes" ? "true" : "false");
  if (view.tier !== "all") request.set("tier", view.tier);
  if (view.status !== "all") request.set("status", view.status);
  if (view.from) request.set("from", view.from);
  if (view.to) request.set("to", view.to);
  return `/admin/level-test/attempts?${request}`;
}

export function hasAttemptFilters(view: LtAttemptsView): boolean {
  return Boolean(view.query.trim() || view.from || view.to) || view.level !== "all" || view.verified !== "all" || view.flagged !== "all" || view.tier !== "all" || view.status !== "all";
}

// ?attempt=<id> → số nguyên dương; thiếu hay lạ thì null.
export function readAttemptParam(params: Params): number | null {
  const raw = params.get("attempt");
  if (!raw || !/^\d{1,18}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// --- Hiển thị

// Vị trí đã hiện (0–3) của lựa chọn gốc `original`; null khi không chọn / không có.
export function shownIndex(options: number[], original: number | null): number | null {
  if (original === null) return null;
  const index = options.indexOf(original);
  return index < 0 ? null : index;
}

export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export function optionLetter(index: number | null): string {
  return index === null ? "—" : (OPTION_LETTERS[index] ?? "?");
}

// Giây có một số lẻ cho thời gian trả lời một câu (7,5 s); null = chưa trả lời.
export function secondsLabel(millis: number | null, locale: "vi" | "en"): string {
  if (millis === null) return "—";
  const value = Math.round(millis / 100) / 10;
  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 1 }).format(value)} s`;
}

// Kết quả vòng 2 của một bài: chưa tới vòng 2 / đang làm / số test qua.
export type CodeState = { kind: "none" } | { kind: "open" } | { kind: "done"; passed: number; total: number; score: number | null };

export function codeState(row: Pick<LtRow, "codeProblem" | "codePassed" | "codeTotal" | "codeScore" | "status">): CodeState {
  if (!row.codeProblem) return { kind: "none" };
  if (row.codeTotal === null) return row.status === "done" ? { kind: "done", passed: 0, total: 0, score: row.codeScore } : { kind: "open" };
  return { kind: "done", passed: row.codePassed ?? 0, total: row.codeTotal, score: row.codeScore };
}

// Tên 14 chủ đề phỏng vấn mà bài kiểm tra hỏi (thư mục src/content/interview).
const TOPIC_LABELS: Record<string, string> = {
  "java-core": "Java core",
  "collections-dsa": "Collections & DSA",
  concurrency: "Concurrency",
  jvm: "JVM",
  "sql-queries": "SQL",
  transactions: "Transactions",
  "data-modeling": "Data modeling",
  "spring-boot": "Spring Boot",
  "jpa-hibernate": "JPA / Hibernate",
  "web-api": "Web API",
  "caching-redis": "Caching & Redis",
  "messaging-kafka": "Messaging & Kafka",
  "system-design": "System design",
  microservices: "Microservices",
};

export function topicLabel(topic: string): string {
  return TOPIC_LABELS[topic] ?? topic;
}
