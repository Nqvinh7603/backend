import type { Locale } from "@/lib/i18n";
import type { ChapterInfo } from "./types";

// Lộ trình trên trang khoá học: các chương gom thành phần. Số chương, số mục, số giờ đều cộng từ dữ liệu thật của khoá.
type Part = { from: number; to: number; title: Record<Locale, string> };
const PARTS: Part[] = [
  { from: 1, to: 5, title: { vi: "Lõi ví: tiền, sổ cái, chuyển khoản", en: "The core: money, ledger, transfers" } },
  { from: 6, to: 8, title: { vi: "Sự kiện, Kafka và Redis", en: "Events, Kafka and Redis" } },
  { from: 9, to: 11, title: { vi: "Đối soát, quan sát, đóng gói", en: "Reconciliation, observability, packaging" } },
  { from: 12, to: 14, title: { vi: "Đưa lên AWS và đo tải", en: "Onto AWS, then load test" } },
];

export type Hours = { min: number; max: number };
export type CurriculumPart = { title: string; chapters: ChapterInfo[]; hours: Hours | null };

// "3–4 giờ" thành 3 và 4. Dạng khác thì null, và tổng của nhóm có nó cũng null (thà không ghi còn hơn ghi thiếu).
export function parseHours(duration: string): Hours | null {
  const match = /^(\d+)(?:\s*[–-]\s*(\d+))?\s*giờ$/.exec(duration.trim());
  return match ? { min: Number(match[1]), max: Number(match[2] ?? match[1]) } : null;
}

export function totalHours(chapters: ChapterInfo[]): Hours | null {
  const hours = chapters.map((chapter) => parseHours(chapter.duration));
  if (!hours.length || hours.some((item) => item === null)) return null;
  return (hours as Hours[]).reduce((sum, item) => ({ min: sum.min + item.min, max: sum.max + item.max }), { min: 0, max: 0 });
}

export const lessonCount = (chapters: ChapterInfo[]) => chapters.reduce((sum, chapter) => sum + (chapter.lessons?.length ?? 0), 0);
export const formatHours = ({ min, max }: Hours) => (min === max ? `${min}` : `${min}–${max}`);

// Bỏ phần chưa có chương nào. Chương nằm ngoài mọi phần (thêm sau này) vào phần cuối, không bị mất khỏi trang.
export function groupChapters(chapters: ChapterInfo[], locale: Locale): CurriculumPart[] {
  const last = PARTS.length - 1;
  return PARTS.map((part, index) => {
    const own = chapters.filter(({ number }) => (number >= part.from && number <= part.to) || (index === last && number > part.to));
    return { title: part.title[locale], chapters: own, hours: totalHours(own) };
  }).filter((part) => part.chapters.length > 0);
}
