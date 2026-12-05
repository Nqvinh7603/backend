import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import type { Locale } from "@/lib/i18n";
import { parseProperties } from "../properties";
import { ACCESS, DIFFICULTIES, KINDS, type PracticeExercise, type PracticeSummary } from "../types";

// Danh mục Luyện code đọc từ thư mục bài tập của API (một nguồn: Spring Boot chấm bài từ cùng các file này).
// Chỉ đọc exercise.properties, statement.<lang>.md và (getPracticeStarter) Main.java ở gốc bài, tức code mẫu;
// solution/, examples/ và hidden/ không bao giờ được mở ở đây.
// Trang /project/ (động theo người xem), /practice/<slug>/ và editor của /project/<lab>/ đọc cả lúc chạy, nên image
// mang theo bản chép chỉ có hai loại file đó (scripts/copy-practice-catalog.mjs) và EXERCISES_DIR=/app/exercises.
// Thiếu thư mục hay không có bài nào thì ném lỗi: build hỏng ngay, thay vì trang hiện "Java 0" trên production.
const exercisesDir = () => process.env.EXERCISES_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../api/src/main/resources/exercises");

function pick<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T, slug: string, key: string): T {
  const raw = value?.trim() ?? fallback;
  if (!(allowed as readonly string[]).includes(raw)) throw new Error(`${slug}: ${key}=${raw} is not one of ${allowed.join(", ")}`);
  return raw as T;
}

async function load(locale: Locale): Promise<PracticeExercise[]> {
  const EXERCISES_DIR = exercisesDir();
  let entries: string[];
  try {
    entries = await fs.readdir(/*turbopackIgnore: true*/ EXERCISES_DIR);
  } catch (error) {
    throw new Error(`Practice catalog: cannot read EXERCISES_DIR=${EXERCISES_DIR}`, { cause: error });
  }
  const exercises = await Promise.all(
    entries.filter((slug) => /^[a-z0-9-]{1,120}$/.test(slug)).map(async (slug): Promise<PracticeExercise | null> => {
      const dir = path.join(/*turbopackIgnore: true*/ EXERCISES_DIR, slug);
      let props: Record<string, string>;
      try {
        props = parseProperties(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, "exercise.properties"), "utf8"));
      } catch {
        return null;
      }
      const kind = pick(props.kind, KINDS, "write", slug, "kind");
      return {
        slug,
        title: props[`title.${locale}`] ?? props["title.vi"],
        kind,
        difficulty: pick(props.difficulty, DIFFICULTIES, "medium", slug, "difficulty"),
        minutes: Number(props.minutes ?? 0),
        topic: props.topic?.trim() ?? "",
        access: pick(props.access, ACCESS, "pro", slug, "access"),
        lab: props.lab?.trim() || null,
        order: Number(props.order ?? 1000),
        statement: await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, `statement.${locale}.md`), "utf8"),
        aiClaim: kind === "fix-ai" ? (props[`aiClaim.${locale}`] ?? null) : null,
      };
    }),
  );
  const found = exercises.filter((item): item is PracticeExercise => item !== null);
  if (!found.length) throw new Error(`Practice catalog: no exercise in EXERCISES_DIR=${EXERCISES_DIR}`);
  return found.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

export async function getPracticeExercises(locale: Locale): Promise<PracticeExercise[]> {
  "use cache";
  cacheLife("max");
  return load(locale);
}

export async function getPracticeSummaries(locale: Locale): Promise<PracticeSummary[]> {
  return (await getPracticeExercises(locale)).map(({ slug, title, kind, difficulty, minutes, topic, access, lab, order }) => ({ slug, title, kind, difficulty, minutes, topic, access, lab, order }));
}

// Code mẫu (Main.java ở gốc bài) cho bản xem trước của khách; thiếu file thì null. Không bao giờ đọc solution/.
export async function getPracticeStarter(slug: string): Promise<string | null> {
  "use cache";
  cacheLife("max");
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  try {
    return await fs.readFile(path.join(/*turbopackIgnore: true*/ exercisesDir(), slug, "Main.java"), "utf8");
  } catch {
    return null;
  }
}

// Chỉ cho test: đọc thẳng, không qua cache của Next.
export const loadPracticeExercisesForTest = load;
