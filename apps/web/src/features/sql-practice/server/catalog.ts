import type { Locale } from "@/lib/i18n";
import type { ResultSet } from "../compare";
import type { Access, Difficulty, Kind, SqlCheck, SqlExerciseSummary, SqlExerciseView, SqlSample, SqlSolution, SqlTable } from "../types";
import catalog from "./catalog.generated.json";
import samples from "./samples.generated.json";

// Bộ bài SQL dựng sẵn (scripts/build-sql-practice.mjs từ src/content/sql-practice). Import JSON nên nằm trong bundle
// của server: route chạy lúc request không cần đọc file nội dung trên máy chủ. Lời giải chỉ ra khỏi đây qua route
// /practice/sql/solution/<slug>/ (proxy chặn bài pro).
type Localized = { vi: string; en: string };
type Entry = {
  slug: string;
  order: number;
  difficulty: Difficulty;
  minutes: number;
  access: Access;
  kind: Kind;
  orderMatters: boolean;
  tables: string[];
  title: Localized;
  prompt: Localized;
  hints: Localized[];
  explain: Localized;
  solution: string;
  starter: Localized;
  expected: ResultSet;
  mistakes: { fingerprint: string; why: Localized }[];
};

const entries = catalog.exercises as Entry[];
const bySlug = new Map(entries.map((entry) => [entry.slug, entry]));

const summary = (entry: Entry, locale: Locale): SqlExerciseSummary => ({ slug: entry.slug, order: entry.order, title: entry.title[locale], difficulty: entry.difficulty, minutes: entry.minutes, access: entry.access, kind: entry.kind });

export function getSqlExercises(locale: Locale): SqlExerciseSummary[] {
  return entries.map((entry) => summary(entry, locale));
}

export function getSqlExercise(locale: Locale, slug: string): SqlExerciseView | null {
  const entry = bySlug.get(slug);
  if (!entry) return null;
  return { ...summary(entry, locale), prompt: entry.prompt[locale], tables: entry.tables, orderMatters: entry.orderMatters, starter: entry.starter[locale], hintCount: entry.hints.length };
}

export function getSqlCheck(locale: Locale, slug: string): SqlCheck | null {
  const entry = bySlug.get(slug);
  if (!entry) return null;
  return { expected: entry.expected, orderMatters: entry.orderMatters, hints: entry.hints.map((hint) => hint[locale]), mistakes: entry.mistakes.map(({ fingerprint, why }) => ({ fingerprint, why: why[locale] })) };
}

export function getSqlSolution(locale: Locale, slug: string): SqlSolution | null {
  const entry = bySlug.get(slug);
  return entry ? { solution: entry.solution, explain: entry.explain[locale] } : null;
}

export function getSqlSchema(): SqlTable[] {
  return catalog.schema as SqlTable[];
}

// Vài dòng đầu của mỗi bảng (scripts/build-sql-practice.mjs), để đề bài hiện lưới dữ liệu mẫu.
export function getSqlSamples(): Record<string, SqlSample> {
  return samples as Record<string, SqlSample>;
}

// Cho proxy: bài lạ coi như pro (giống câu phỏng vấn), để không lỡ trả dữ liệu khi slug gõ sai biến thể.
export function sqlExerciseAccess(slug: string): Access {
  return bySlug.get(slug)?.access ?? "pro";
}
