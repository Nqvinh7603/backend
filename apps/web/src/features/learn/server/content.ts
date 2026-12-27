import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cacheLife } from "next/cache";
import { renderMarkdown, type Heading } from "@/features/posts/server/markdown";
import { localePath, type Locale } from "@/lib/i18n";
import { learnStages } from "@shared/data/learn";
import { codeLines, prepareLesson, splitAtMarks } from "../blocks";
import { neighbors } from "../path";
import { learnStrings } from "../strings";
import { lessonPath, type LessonInfo, type LessonPart, type StageInfo, type TraceStep } from "../types";

// Bài học "Học từ số 0": src/content/learn/{vi,en}/<slug>.md ở gốc repo, thứ tự ở src/data/learn.ts. Trong image Docker, LEARN_DIR
// trỏ tới bản chép kèm theo. Bài có trong learn.ts mà chưa có file thì chưa hiện; chặng chưa có bài nào vẫn hiện tên, ghi "Đang viết".
const LEARN_DIR = process.env.LEARN_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../../src/content/learn");
const PRACTICE_HEADING: Record<Locale, string> = { vi: "Tự làm", en: "Your turn" };

async function readLesson(locale: Locale, slug: string): Promise<{ info: LessonInfo; body: string } | null> {
  let raw: string;
  try {
    raw = await fs.readFile(path.join(/*turbopackIgnore: true*/ LEARN_DIR, locale, `${slug}.md`), "utf8");
  } catch {
    return null;
  }
  const { data, content } = matter(raw);
  return { info: { slug, title: String(data.title), goal: String(data.goal ?? ""), minutes: Number(data.minutes ?? 10), kind: data.kind === "project" || data.kind === "sheet" ? data.kind : "lesson" }, body: content };
}

export async function getStages(locale: Locale): Promise<StageInfo[]> {
  "use cache";
  cacheLife("max");
  return Promise.all(
    learnStages.map(async (stage, index) => ({
      id: stage.id,
      number: index + 1,
      title: stage.title[locale],
      outcome: stage.outcome[locale],
      why: stage.why[locale],
      hours: stage.hours,
      lessons: (await Promise.all(stage.lessons.map((lesson) => readLesson(locale, lesson.slug)))).flatMap((lesson) => (lesson ? [lesson.info] : [])),
    })),
  );
}

// Bài tập của một bài học: thanh trên của màn làm bài dẫn về bài học và sang bài sau, thay cho danh sách bài tập chung.
export async function lessonNavOf(locale: Locale, exercise: { java: string } | { sql: string }) {
  const entry = learnStages.flatMap((stage) => stage.lessons).find((lesson) => ("java" in exercise ? lesson.exercise === exercise.java : lesson.sql === exercise.sql));
  const around = entry && neighbors(await getStages(locale), entry.slug);
  if (!around) return null;
  const href = (slug: string) => localePath(locale, lessonPath(slug));
  return { listHref: href(entry.slug), listLabel: learnStrings(locale).lesson.backToLesson, position: around.stage.lessons[around.index].title, next: around.next && { href: href(around.next.slug), title: around.next.title } };
}

export async function getLesson(locale: Locale, slug: string): Promise<{ info: LessonInfo; parts: LessonPart[]; headings: Heading[] } | null> {
  "use cache";
  cacheLife("max");
  const entry = learnStages.flatMap((stage) => stage.lessons).find((lesson) => lesson.slug === slug);
  const lesson = entry && (await readLesson(locale, slug));
  if (!entry || !lesson) return null;
  const labels = learnStrings(locale).lesson;
  const { text, traces } = prepareLesson(lesson.body, { result: labels.result, error: labels.error, input: labels.input, practiceHeading: PRACTICE_HEADING[locale] }, Boolean(entry.exercise ?? entry.sql));
  const { html, headings } = await renderMarkdown(text);
  const parts = await Promise.all(
    splitAtMarks(html).map(async (part): Promise<LessonPart> => {
      if (typeof part === "string") return { kind: "html", html: part };
      if (part.mark === "practice") return { kind: "practice" };
      return readTrace(part.mark.slice("trace:".length), traces);
    }),
  );
  return { info: lesson.info, parts, headings };
}

async function readTrace(key: string, traces: ReturnType<typeof prepareLesson>["traces"]): Promise<LessonPart> {
  const block = traces.get(key)!;
  const { html } = await renderMarkdown(`\`\`\`java\n${block.code}\`\`\``);
  const steps = JSON.parse(await fs.readFile(path.join(/*turbopackIgnore: true*/ LEARN_DIR, "traces", `${key}.json`), "utf8")) as TraceStep[];
  return { kind: "trace", lines: codeLines(html), steps, stdin: block.stdin };
}
