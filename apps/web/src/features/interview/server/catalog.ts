import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cacheLife } from "next/cache";
import { visibilitySets } from "@/features/content/server/visibility";
import { getPosts } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { questionCardId } from "@/features/progress/question-ids";
import { localePath, type Locale } from "@/lib/i18n";
import type { QuestionCard } from "../deck";
import { compareQuestions, isLevel, splitSections, type QuestionLevel } from "./parse";

// Bộ câu hỏi phỏng vấn riêng, không rút từ bài viết: src/content/interview/<vi|en>/<chủ đề>/<slug>.md,
// mỗi chủ đề có _index.md (tên, mô tả, thứ tự). Hai tầng: Chủ đề → Câu hỏi, mỗi câu một URL /interview/<chủ đề>/<slug>/.
// Trong image Docker, INTERVIEW_DIR trỏ tới bản chép kèm theo.
const INTERVIEW_DIR = process.env.INTERVIEW_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../../src/content/interview");

export type LevelCounts = Record<QuestionLevel, number>;
export type QuestionBrief = { id: string; slug: string; title: string; level: QuestionLevel; tags: string[] };
export type TopicSummary = { id: string; title: string; description: string; questionCount: number; levels: LevelCounts };
export type CatalogTopic = TopicSummary & { questions: QuestionBrief[] };
type FullQuestion = QuestionBrief & { topic: string; order: number; posts: string[]; related: string[]; markdown: string };
type FullTopic = Omit<TopicSummary, "questionCount" | "levels"> & { order: number; questions: FullQuestion[] };

// Đọc cả thư mục một lần mỗi tiến trình (giống bài viết): giá trị lớn (kèm Markdown) không đi qua "use cache",
// vì mục cache bị chép vào dữ liệu prerender của từng trang gọi tới. Các hàm cache bên dưới chỉ trả phần nhỏ.
const parsed = new Map<Locale, Promise<FullTopic[]>>();
const parsedAt = new Map<Locale, number>();

function readLocale(locale: Locale): Promise<FullTopic[]> {
  const isStale = process.env.NODE_ENV !== "production" && Date.now() - (parsedAt.get(locale) ?? 0) > 2000;
  let pending = parsed.get(locale);
  if (!pending || isStale) {
    pending = parseLocale(locale);
    parsed.set(locale, pending);
    parsedAt.set(locale, Date.now());
    pending.catch(() => parsed.delete(locale));
  }
  return pending;
}

async function parseLocale(locale: Locale): Promise<FullTopic[]> {
  const root = path.join(/*turbopackIgnore: true*/ INTERVIEW_DIR, locale);
  const dirs = (await fs.readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const topics = await Promise.all(
    dirs.map(async (id): Promise<FullTopic> => {
      const dir = path.join(/*turbopackIgnore: true*/ root, id);
      const files = await fs.readdir(dir);
      const index = files.includes("_index.md") ? matter(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, "_index.md"), "utf8")).data : {};
      const questions = await Promise.all(
        files
          .filter((file) => /^[^_].*\.md$/.test(file))
          .map(async (file): Promise<FullQuestion> => {
            const slug = file.replace(/\.md$/, "");
            const { data, content } = matter(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8"));
            return {
              id: questionCardId(slug),
              slug,
              topic: id,
              title: String(data.title ?? slug),
              level: isLevel(data.level) ? data.level : "mid",
              order: Number.isFinite(data.order) ? Number(data.order) : 9999,
              tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
              posts: Array.isArray(data.posts) ? data.posts.map(String) : [],
              related: Array.isArray(data.related) ? data.related.map(String) : [],
              markdown: content,
            };
          }),
      );
      return { id, title: String(index.title ?? id), description: String(index.description ?? ""), order: Number(index.order ?? 999), questions: questions.sort(compareQuestions) };
    }),
  );
  return topics.filter((topic) => topic.questions.length > 0).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

// Bộ câu hỏi đã bỏ câu ẩn (trạng thái ở features/content); chủ đề không còn câu nào thì bỏ luôn.
// Câu "chỉ thành viên" giữ nguyên: cả mục Phỏng vấn đã cần đăng nhập.
async function visibleTopics(locale: Locale): Promise<FullTopic[]> {
  const [topics, vis] = await Promise.all([readLocale(locale), visibilitySets("question", locale)]);
  if (!vis.hidden.size) return topics;
  return topics.map((topic) => ({ ...topic, questions: topic.questions.filter((question) => !vis.hidden.has(question.slug)) })).filter((topic) => topic.questions.length > 0);
}

const brief = ({ id, slug, title, level, tags }: FullQuestion): QuestionBrief => ({ id, slug, title, level, tags });

function countLevels(questions: { level: QuestionLevel }[]): LevelCounts {
  const counts: LevelCounts = { junior: 0, mid: 0, senior: 0 };
  for (const question of questions) counts[question.level]++;
  return counts;
}

function summary(topic: FullTopic): TopicSummary {
  return { id: topic.id, title: topic.title, description: topic.description, questionCount: topic.questions.length, levels: countLevels(topic.questions) };
}

export function questionHref(locale: Locale, topic: string, question?: string) {
  return localePath(locale, `/interview/${topic}/${question ? `${question}/` : ""}`);
}

// Tóm tắt các chủ đề (không có câu hỏi): trang Phỏng vấn, Phỏng vấn thử, Ôn lại.
export async function getTopicSummaries(locale: Locale): Promise<TopicSummary[]> {
  "use cache";
  cacheLife("max");
  return (await visibleTopics(locale)).map(summary);
}

// Slug câu theo chủ đề, để trang Phỏng vấn tô tiến độ từng chủ đề (id = "kb-" + slug, ghép ở trình duyệt cho gọn).
export async function getTopicSlugs(locale: Locale): Promise<Record<string, string[]>> {
  "use cache";
  cacheLife("max");
  return Object.fromEntries((await visibleTopics(locale)).map((topic) => [topic.id, topic.questions.map((question) => question.slug)]));
}

// Một chủ đề kèm danh sách câu (không đáp án).
export async function getTopic(locale: Locale, topicId: string): Promise<CatalogTopic | undefined> {
  "use cache";
  cacheLife("max");
  const topic = (await visibleTopics(locale)).find((item) => item.id === topicId);
  return topic && { ...summary(topic), questions: topic.questions.map(brief) };
}

// Chỉ tên các chủ đề (cho ô tìm kiếm ở layout: layout chạy trên mọi trang nên chỉ được đọc thứ thật nhỏ).
export async function getInterviewTopics(locale: Locale): Promise<{ id: string; title: string }[]> {
  "use cache";
  cacheLife("max");
  return (await visibleTopics(locale)).map((topic) => ({ id: topic.id, title: topic.title }));
}

// Bản nhẹ của mọi câu (không đáp án) cho Ôn lại, Phỏng vấn thử, chỉ mục tìm kiếm và trang Đã lưu.
export async function getQuestionDeck(locale: Locale): Promise<QuestionCard[]> {
  "use cache";
  cacheLife("max");
  return (await visibleTopics(locale)).flatMap((topic) => topic.questions.map((question) => ({ id: question.id, title: question.title, level: question.level, topic: topic.id, href: questionHref(locale, topic.id, question.slug) })));
}

export async function interviewTotal(locale: Locale): Promise<number> {
  "use cache";
  cacheLife("max");
  return (await visibleTopics(locale)).reduce((sum, topic) => sum + topic.questions.length, 0);
}

export type RenderedAnswer = { short: string; details: string; tips: string };

export async function renderAnswer(markdown: string): Promise<RenderedAnswer> {
  const sections = splitSections(markdown);
  const html = async (text: string) => (text ? (await renderMarkdown(text)).html : "");
  const [short, details, tips] = await Promise.all([html(sections.short), html(sections.details), html(sections.tips)]);
  return { short, details, tips };
}

type Link = { title: string; href: string };
export type QuestionPageData = {
  topic: { id: string; title: string };
  items: QuestionBrief[];
  index: number;
  question: QuestionBrief;
  answer: RenderedAnswer;
  related: Link[];
  posts: Link[];
  nextTopic?: { id: string; title: string };
};

// Dữ liệu một trang câu hỏi, gói nhỏ: danh sách câu của chủ đề (không đáp án) và đáp án của đúng câu này.
// Trang câu hỏi render theo yêu cầu (không prerender hàng trăm trang lúc build), kết quả cache theo từng câu.
export async function getQuestionPage(locale: Locale, topicId: string, questionSlug: string): Promise<QuestionPageData | undefined> {
  "use cache";
  cacheLife("max");
  // Câu ẩn vẫn dựng được (proxy chỉ cho quản trị xem trước); danh sách câu bên cạnh và câu liên quan bỏ câu ẩn khác.
  const [all, vis] = await Promise.all([readLocale(locale), visibilitySets("question", locale)]);
  const topics = all.map((item) => ({ ...item, questions: item.questions.filter((entry) => entry.slug === questionSlug || !vis.hidden.has(entry.slug)) })).filter((item) => item.questions.length > 0);
  const topicIndex = topics.findIndex((item) => item.id === topicId);
  const topic = topics[topicIndex];
  const index = topic?.questions.findIndex((item) => item.slug === questionSlug) ?? -1;
  if (!topic || index === -1) return undefined;
  const question = topic.questions[index];
  const bySlug = new Map(topics.flatMap((item) => item.questions.map((entry) => [entry.slug, entry] as const)));
  const postTitles = new Map((await getPosts(locale)).map((post) => [post.slug, post.title]));
  const next = topics[topicIndex + 1];
  return {
    topic: { id: topic.id, title: topic.title },
    items: topic.questions.map(brief),
    index,
    question: brief(question),
    answer: await renderAnswer(question.markdown),
    related: question.related.flatMap((slug) => {
      const entry = bySlug.get(slug);
      return entry ? [{ title: entry.title, href: questionHref(locale, entry.topic, entry.slug) }] : [];
    }),
    posts: question.posts.flatMap((slug) => {
      const title = postTitles.get(slug);
      return title ? [{ title, href: localePath(locale, `/posts/${slug}/`) }] : [];
    }),
    nextTopic: next && { id: next.id, title: next.title },
  };
}

// Đáp án (HTML) của mọi câu trong một chủ đề, theo id; Ôn lại và Phỏng vấn thử tải khi mở câu của chủ đề đó.
export async function getTopicAnswers(locale: Locale, topicId: string): Promise<Record<string, RenderedAnswer>> {
  "use cache";
  cacheLife("max");
  const topic = (await visibleTopics(locale)).find((item) => item.id === topicId);
  if (!topic) return {};
  return Object.fromEntries(await Promise.all(topic.questions.map(async (question) => [question.id, await renderAnswer(question.markdown)] as const)));
}

export type PostInterviewLinks = { topics: { id: string; title: string; href: string }[]; questions: (Link & { level: QuestionLevel })[] };

// Khối "Ôn câu hỏi phỏng vấn về chủ đề này" cuối bài: câu hỏi ghi bài này trong `posts`, chủ đề của chúng.
export async function getPostInterviewLinks(locale: Locale, postSlug: string, limit = 6): Promise<PostInterviewLinks> {
  "use cache";
  cacheLife("max");
  const topics = await visibleTopics(locale);
  const matches = topics.flatMap((topic) => topic.questions.filter((question) => question.posts.includes(postSlug)).map((question) => ({ topic, question })));
  // Câu ghi bài này đầu tiên trong `posts` (bài chính) lên trước.
  matches.sort((a, b) => a.question.posts.indexOf(postSlug) - b.question.posts.indexOf(postSlug));
  const topicIds = [...new Set(matches.map((match) => match.topic.id))];
  return {
    topics: topicIds.map((id) => {
      const topic = topics.find((item) => item.id === id)!;
      return { id, title: topic.title, href: questionHref(locale, id) };
    }),
    questions: matches.slice(0, limit).map(({ topic, question }) => ({ title: question.title, href: questionHref(locale, topic.id, question.slug), level: question.level })),
  };
}
