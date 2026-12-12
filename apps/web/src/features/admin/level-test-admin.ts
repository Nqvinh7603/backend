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

// --- Đề thi (12/12/2026): ngân hàng câu vòng 1 và bài code vòng 2, GET /api/admin/level-test/bank*, bật / tắt (content.manage).

export type LtBankFlag = "too_hard" | "no_discrimination" | "too_easy" | "ok" | "no_data";
// correctPercent / timeoutPercent null = chưa ai trả lời trong khoảng; discrimination null = chưa đủ câu ở nhóm điểm cao / thấp.
// question: chữ câu trắc nghiệm, route web thêm từ nội dung (không có khi câu không còn trong nội dung).
export type LtBankRow = {
  slug: string;
  topic: string;
  area: string;
  level: string;
  titleVi: string;
  titleEn: string;
  free: boolean;
  enabled: boolean;
  note: string | null;
  asked: number;
  correct: number;
  correctPercent: number | null;
  averageMillis: number | null;
  timeoutPercent: number | null;
  discrimination: number | null;
  flag: LtBankFlag;
  lastAskedAt: string | null;
  question?: string;
};
// Một ô (mảng × cấp) của kế hoạch đề: needed câu mỗi đề, total câu có, enabled câu đang dùng. short: thiếu, đề lấy câu cấp
// gần nhất; low: ít hơn bucketLow, người làm lại sớm sẽ gặp câu cũ.
export type LtBucket = { area: string; level: string; needed: number; total: number; enabled: number; state: "ok" | "low" | "short" };
export type LtThresholds = { tooEasyPercent: number; tooHardPercent: number; lowDiscrimination: number; minAnswers: number; minGroupAnswers: number; bucketLow: number; questions: number };
export type LtBankPage = { items: LtBankRow[]; total: number; counts: { questions: number; enabled: number; disabled: number; problems: number }; buckets: LtBucket[]; thresholds: LtThresholds };
export type LtToggle = { enabled: boolean; note: string | null; updatedBy: number | null; updatedByName: string | null; updatedByEmail: string | null; updatedAt: string };
// pick: vị trí gốc (0–3) của lựa chọn; millis null = hết giờ / chưa trả lời.
export type LtRecent = { attemptId: number; publicId: string; userId: number; email: string; name: string | null; servedAt: string | null; pick: number | null; correct: boolean | null; timedOut: boolean; millis: number | null; mcqScore: number | null };
// picks[i] = số lần chọn lựa chọn gốc i. Route web thêm title, text (câu hỏi), options (thứ tự gốc), why.
export type LtBankDetail = { question: LtBankRow; answer: number; picks: number[]; skipped: number; timedOut: number; recent: LtRecent[]; toggle: LtToggle | null; title?: string; text?: string; options?: string[]; why?: string };
export type LtProblem = { slug: string; titleVi: string; titleEn: string; difficulty: string; lab: boolean; enabled: boolean; note: string | null; attempts: number; submitted: number; allPassed: number; passRate: number | null; averagePassed: number | null; averageTotal: number | null; averageScore: number | null };
export type LtProblems = { items: LtProblem[]; difficulties: { difficulty: string; total: number; enabled: number }[] };

export const LT_BANK_STATUSES = ["all", "enabled", "disabled"] as const;
export const LT_BANK_FLAGS = ["all", "problem", "too_hard", "no_discrimination", "too_easy", "ok", "no_data"] as const;
export const LT_BANK_SORTS = ["problem", "asked", "correct", "discrimination", "timeout", "time"] as const;
export const LT_BANK_LEVELS = ["all", "junior", "mid", "senior"] as const;
export type LtBankStatus = (typeof LT_BANK_STATUSES)[number];
export type LtBankFlagFilter = (typeof LT_BANK_FLAGS)[number];
export type LtBankSort = (typeof LT_BANK_SORTS)[number];
export type LtBankLevel = (typeof LT_BANK_LEVELS)[number];
// Số liệu mặc định tính trên mọi bài (câu cần đủ lượt trả lời mới có nhãn).
export const LT_BANK_DEFAULTS = { range: "all", topic: "all", level: "all", status: "all", flag: "all", sort: "problem", ...PAGE_DEFAULTS };

// Mảng → các chủ đề (khớp LevelTestArea ở API).
export const LT_AREA_TOPICS: Record<string, readonly string[]> = {
  java: ["java-core", "collections-dsa"],
  concurrency: ["concurrency"],
  jvm: ["jvm"],
  database: ["sql-queries", "transactions", "data-modeling"],
  spring: ["spring-boot", "jpa-hibernate", "web-api"],
  messaging: ["caching-redis", "messaging-kafka"],
  "system-design": ["system-design", "microservices"],
};
const LT_TOPICS = Object.values(LT_AREA_TOPICS).flat();

export type LtBankView = { range: LtRange; query: string; topic: string; level: LtBankLevel; status: LtBankStatus; flag: LtBankFlagFilter; sort: LtBankSort; paging: Paging };

export function readBankView(params: Params): LtBankView {
  const topic = params.get("topic") ?? "all";
  return {
    range: readEnum(params, "range", LT_RANGES, "all"),
    query: params.get("q") ?? "",
    topic: LT_TOPICS.includes(topic) ? topic : "all",
    level: readEnum(params, "level", LT_BANK_LEVELS, "all"),
    status: readEnum(params, "status", LT_BANK_STATUSES, "all"),
    flag: readEnum(params, "flag", LT_BANK_FLAGS, "all"),
    sort: readEnum(params, "sort", LT_BANK_SORTS, "problem"),
    paging: readPaging(params),
  };
}

// Khoảng ngày (from / to) của lựa chọn, để ghép vào mọi lời gọi của tab (rỗng = mọi bài).
export function rangeParams(range: LtRange, today: string): URLSearchParams {
  const days = rangeDays(range, today);
  return new URLSearchParams(days ?? {});
}

// Tham số GET /api/admin/level-test/bank (route web /admin/level-test/questions/ chuyển nguyên) cho trang đang xem.
export function bankQuery(view: LtBankView, today: string): string {
  const request = new URLSearchParams(pagingQuery(view.paging));
  for (const [key, value] of rangeParams(view.range, today)) request.set(key, value);
  if (view.query.trim()) request.set("q", view.query.trim());
  if (view.topic !== "all") request.set("topic", view.topic);
  if (view.level !== "all") request.set("level", view.level);
  if (view.status !== "all") request.set("status", view.status);
  if (view.flag !== "all") request.set("flag", view.flag);
  if (view.sort !== "problem") request.set("sort", view.sort);
  return request.toString();
}

export function hasBankFilters(view: LtBankView): boolean {
  return Boolean(view.query.trim()) || view.topic !== "all" || view.level !== "all" || view.status !== "all" || view.flag !== "all";
}

// ?question=<slug> → slug hợp lệ của câu phỏng vấn; lạ thì null.
export function readQuestionParam(params: Params): string | null {
  const raw = params.get("question");
  return raw && /^[a-z0-9][a-z0-9-]{0,199}$/.test(raw) ? raw : null;
}

// Phần trăm của một lựa chọn trong mọi câu trả lời có chọn (0 khi chưa ai chọn).
export function pickShare(picks: number[], index: number): number {
  const total = picks.reduce((sum, value) => sum + value, 0);
  return total === 0 ? 0 : Math.round((100 * (picks[index] ?? 0)) / total);
}

// Hệ số phân loại hai số lẻ theo locale (0,35 / 0.35); null = "—".
export function discriminationLabel(value: number | null, locale: "vi" | "en"): string {
  if (value === null) return "—";
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}
