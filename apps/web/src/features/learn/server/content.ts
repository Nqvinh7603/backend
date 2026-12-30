import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cacheLife } from "next/cache";
import { cutTeaser } from "@/features/posts/paywall";
import { renderMarkdown, type Heading } from "@/features/posts/server/markdown";
import { localePath, type Locale } from "@/lib/i18n";
import { isFreeLesson, learnStages } from "@shared/data/learn";
import { codeLines, prepareLesson, splitAtMarks } from "../blocks";
import { neighbors } from "../path";
import { learnStrings } from "../strings";
import { lessonPath, PATH_HOME, type LessonInfo, type LessonLock, type LessonPart, type StageInfo, type TraceStep } from "../types";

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
  return { info: { slug, title: String(data.title), goal: String(data.goal ?? ""), minutes: Number(data.minutes ?? 10), kind: data.kind === "project" || data.kind === "sheet" ? data.kind : "lesson", isPro: !isFreeLesson(slug) }, body: content };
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

// Bài viết đào sâu cần nền gì: bài học đầu tiên trỏ tới nó trong learn.ts (`posts`), không có thì chặng 5 cho các mảng nâng cao.
const ADVANCED_AREAS = new Set(["system-design", "messaging", "concurrency"]);

export async function basicsOfPost(locale: Locale, slug: string, area?: string): Promise<{ title: string; href: string; isStage: boolean } | null> {
  const stages = await getStages(locale);
  const mapped = learnStages.flatMap((stage) => stage.lessons).find((lesson) => lesson.posts?.includes(slug));
  const lesson = mapped && stages.flatMap((stage) => stage.lessons).find((item) => item.slug === mapped.slug);
  if (lesson) return { title: lesson.title, href: localePath(locale, lessonPath(lesson.slug)), isStage: false };
  const web = stages.find((stage) => stage.id === "web-spring");
  return web && area && ADVANCED_AREAS.has(area) ? { title: web.title, href: localePath(locale, `${PATH_HOME}#${web.id}`), isStage: true } : null;
}

// Bài tập của một bài học: thanh trên của màn làm bài dẫn về bài học và sang bài sau, thay cho danh sách bài tập chung.
export async function lessonNavOf(locale: Locale, exercise: { java: string } | { sql: string }) {
  const entry = learnStages.flatMap((stage) => stage.lessons).find((lesson) => ("java" in exercise ? lesson.exercise === exercise.java : lesson.sql === exercise.sql));
  const around = entry && neighbors(await getStages(locale), entry.slug);
  if (!around) return null;
  const href = (slug: string) => localePath(locale, lessonPath(slug));
  return { listHref: href(entry.slug), listLabel: learnStrings(locale).lesson.backToLesson, position: around.stage.lessons[around.index].title, next: around.next && { href: href(around.next.slug), title: around.next.title } };
}

// mode "teaser": chỉ dựng phần đầu bài (features/posts/paywall.ts), phần sau chỗ cắt không bao giờ có trong HTML hay RSC của bản này.
export async function getLesson(locale: Locale, slug: string, mode: "full" | "teaser" = "full"): Promise<{ info: LessonInfo; parts: LessonPart[]; headings: Heading[]; lock?: LessonLock } | null> {
  "use cache";
  cacheLife("max");
  const entry = learnStages.flatMap((stage) => stage.lessons).find((lesson) => lesson.slug === slug);
  const lesson = entry && (await readLesson(locale, slug));
  if (!entry || !lesson) return null;
  const labels = learnStrings(locale).lesson;
  const cut = mode === "teaser" ? cutTeaser(lesson.body, "pro") : null;
  const { text, traces } = prepareLesson(cut ? cut.teaser : lesson.body, { result: labels.result, error: labels.error, input: labels.input, practiceHeading: PRACTICE_HEADING[locale] }, !cut && Boolean(entry.exercise ?? entry.sql));
  const { html, headings } = await renderMarkdown(text);
  const parts = await Promise.all(
    splitAtMarks(html).map(async (part): Promise<LessonPart> => {
      if (typeof part === "string") return { kind: "html", html: part };
      if (part.mark === "practice") return { kind: "practice" };
      return readTrace(part.mark.slice("trace:".length), traces);
    }),
  );
  const lock = cut ? { minutes: Math.max(1, Math.round((1 - cut.teaserWords / cut.words) * lesson.info.minutes)), outline: cut.outline } : undefined;
  return { info: lesson.info, parts, headings, lock };
}

async function readTrace(key: string, traces: ReturnType<typeof prepareLesson>["traces"]): Promise<LessonPart> {
  const block = traces.get(key)!;
  const { html } = await renderMarkdown(`\`\`\`java\n${block.code}\`\`\``);
  const steps = JSON.parse(await fs.readFile(path.join(/*turbopackIgnore: true*/ LEARN_DIR, "traces", `${key}.json`), "utf8")) as TraceStep[];
  return { kind: "trace", lines: codeLines(html), steps, stdin: block.stdin, code: block.code };
}
