import { localePath, type Locale } from "@/lib/i18n";

// "Năm 2026 của dân backend" (27/12/2026): 12 câu Có / Không, các câu "Có" thành một tờ git log của năm, kèm một danh hiệu.
// Trò chơi chạy hết ở trình duyệt, không gửi gì lên máy chủ; kết quả nằm trọn trong URL (formatYear / parseYear).
export type Group = "fire" | "luck" | "later" | "door" | "clean";
export type YearTitle = "none" | "all" | "calm" | Group;
export type YearItem = {
  id: string;
  group: Group;
  // Điểm cộng cho nhóm khi trả lời "Có": việc càng hiếm càng nặng, để danh hiệu theo chuyện riêng của người chơi.
  weight: number;
  // Commit của việc này trong tờ log. `at` là ngày giờ viết sẵn (tháng, ngày, thứ 0 = chủ nhật, giờ).
  hash: string;
  at: readonly [month: number, day: number, weekday: number, time: string];
  added: number;
  removed: number;
};

// Thứ tự ở đây là thứ tự hỏi VÀ thứ tự bit trong URL. Đổi, thêm, bớt câu thì tăng VERSION, không thì link cũ ra sai kết quả.
export const ITEMS = [
  { id: "friday", group: "luck", weight: 3, hash: "fa11bac", at: [3, 13, 5, "16:55"], added: 1, removed: 1 },
  { id: "restart", group: "fire", weight: 2, hash: "0ff0000", at: [6, 9, 2, "14:32"], added: 0, removed: 0 },
  { id: "todo", group: "later", weight: 2, hash: "1a7e000", at: [1, 7, 3, "09:41"], added: 1, removed: 0 },
  { id: "meeting", group: "later", weight: 2, hash: "b0a4d60", at: [8, 20, 4, "15:58"], added: 1, removed: 1 },
  { id: "midnight", group: "fire", weight: 3, hash: "deadbed", at: [4, 22, 3, "00:47"], added: 9, removed: 2 },
  { id: "lgtm", group: "luck", weight: 2, hash: "b1dfeed", at: [10, 8, 4, "17:48"], added: 2140, removed: 96 },
  { id: "works", group: "later", weight: 3, hash: "10ca1ed", at: [5, 12, 2, "10:20"], added: 1, removed: 0 },
  { id: "linkedin", group: "door", weight: 3, hash: "facade0", at: [11, 11, 3, "23:08"], added: 3, removed: 0 },
  { id: "where", group: "fire", weight: 3, hash: "badda7a", at: [7, 15, 3, "11:58"], added: 48213, removed: 48213 },
  { id: "ai", group: "luck", weight: 3, hash: "a1a1a1a", at: [9, 15, 2, "14:05"], added: 312, removed: 4 },
  { id: "interview", group: "door", weight: 4, hash: "c0ffee5", at: [11, 19, 4, "10:15"], added: 1, removed: 0 },
  { id: "delete", group: "clean", weight: 5, hash: "de1e7ed", at: [12, 10, 4, "16:12"], added: 0, removed: 4812 },
] as const satisfies readonly YearItem[];

export type ItemId = (typeof ITEMS)[number]["id"];
export const TOTAL = ITEMS.length;
export const FULL_MASK = (1 << TOTAL) - 1;

export function maskOf(answers: readonly boolean[]) {
  return answers.slice(0, TOTAL).reduce((mask, isYes, index) => (isYes ? mask | (1 << index) : mask), 0);
}

export function isYes(mask: number, index: number) {
  return ((mask >> index) & 1) === 1;
}

export type YearCommit = (typeof ITEMS)[number] & { index: number };

// Các việc đã "Có", từ tháng 1 tới tháng 12 (git log --reverse).
export function commitsOf(mask: number): YearCommit[] {
  return ITEMS.map((item, index) => ({ ...item, index }))
    .filter((item) => isYes(mask, item.index))
    .sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
}

// Bằng điểm thì nhóm đứng trước thắng (nhóm ít việc đứng trước, không thì chẳng bao giờ tới lượt).
const PRIORITY: readonly Group[] = ["clean", "door", "later", "fire", "luck"];
const CALM_MAX = 2;

export function titleOf(mask: number): YearTitle {
  const commits = commitsOf(mask);
  if (commits.length === 0) return "none";
  if (commits.length === TOTAL) return "all";
  if (commits.length <= CALM_MAX) return "calm";
  const score = (group: Group) => commits.reduce((sum, commit) => (commit.group === group ? sum + commit.weight : sum), 0);
  return PRIORITY.reduce((best, group) => (score(group) > score(best) ? group : best));
}

// --- link chia sẻ --------------------------------------------------------------------------------------------
// /share/nam-2026/<phiên bản>-<ba chữ số hex>/. Mỗi kết quả đúng một cách viết; sai một ký tự là null và trang về màn mở.
const VERSION = 1;
const RESULT = /^1-([0-9a-f]{3})$/;

export function formatYear(mask: number) {
  return `${VERSION}-${(mask & FULL_MASK).toString(16).padStart(3, "0")}`;
}

export function parseYear(value: string): number | null {
  const match = RESULT.exec(value);
  return match ? Number.parseInt(match[1], 16) : null;
}

export function yearPath(locale: Locale) {
  return localePath(locale, "/nam-2026/");
}

export function yearResultPath(locale: Locale, mask: number) {
  return localePath(locale, `/share/nam-2026/${formatYear(mask)}/`);
}

// og: ngang 1200×630 (thẻ khi dán link). post: dọc 1080×1350, để đăng Threads.
export const IMAGE_FORMATS = ["og", "post"] as const;
export type ImageFormat = (typeof IMAGE_FORMATS)[number];
export const YEAR_COVER = "cover";

export function isImageFormat(value: string): value is ImageFormat {
  return (IMAGE_FORMATS as readonly string[]).includes(value);
}

export function yearImagePath(locale: Locale, format: ImageFormat, mask: number | null) {
  return `/card/nam-2026/${locale}/${format}/${mask === null ? YEAR_COVER : formatYear(mask)}`;
}

// --- chữ trong tờ log ----------------------------------------------------------------------------------------
const WEEKDAYS = { vi: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] } as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export function commitDay(locale: Locale, { at: [month, day] }: Pick<YearItem, "at">) {
  const dd = String(day).padStart(2, "0");
  return locale === "vi" ? `${dd}/${String(month).padStart(2, "0")}` : `${MONTHS[month - 1]} ${dd}`;
}

export function commitDate(locale: Locale, item: Pick<YearItem, "at">) {
  return `${WEEKDAYS[locale][item.at[2]]} ${commitDay(locale, item)} ${item.at[3]}`;
}

export function formatCount(locale: Locale, value: number) {
  return String(value).replace(/\B(?=(\d{3})+$)/g, locale === "vi" ? "." : ",");
}
