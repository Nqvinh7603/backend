import "server-only";
import { cacheLife } from "next/cache";
import { getPostsWithBody } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { localePath, type Locale } from "@/lib/i18n";
import { AREAS, areaNames, type Area } from "@shared/lib/taxonomy";
import type { QuestionCard } from "../deck";
import { extractInterviews, splitAnswer, uniqueSlugs, type QuestionLevel } from "./parse";

// Ba tầng như sách hỏi đáp: Chủ đề (khu vực trong taxonomy) → Bộ (một bài viết) → Câu hỏi (một khối :::interview).
// Mỗi câu có URL riêng: /interview/<chủ đề>/<bài>/<slug câu>/.

export type CatalogQuestion = { id: string; slug: string; title: string; level?: QuestionLevel };
export type CatalogSet = { slug: string; title: string; description: string; level?: QuestionLevel; questions: CatalogQuestion[] };
export type CatalogTopic = { id: Area; title: string; sets: CatalogSet[]; questionCount: number };
type FullQuestion = CatalogQuestion & { markdown: string };
type FullSet = Omit<CatalogSet, "questions"> & { questions: FullQuestion[] };
type FullTopic = Omit<CatalogTopic, "sets"> & { sets: FullSet[] };

const LEVEL_ORDER: Record<string, number> = { junior: 0, mid: 1, senior: 2 };
const built = new WeakMap<object, FullTopic[]>();

// Bản đầy đủ (kèm Markdown đáp án), chỉ dùng bên trong các hàm cache bên dưới; nhớ theo bộ bài đã đọc.
async function fullCatalog(locale: Locale): Promise<FullTopic[]> {
  const posts = await getPostsWithBody(locale);
  const cached = built.get(posts);
  if (cached) return cached;
  const topics = AREAS.map((area) => {
    const sets: FullSet[] = posts
      .filter((post) => post.area === area)
      .map((post) => {
        const parsed = extractInterviews(post.body);
        const slugs = uniqueSlugs(parsed.map((question) => question.title));
        return { slug: post.slug, title: post.title, description: post.description, level: post.level, questions: parsed.map((question, index) => ({ ...question, slug: slugs[index] })) };
      })
      .filter((set) => set.questions.length > 0)
      .sort((a, b) => (LEVEL_ORDER[a.level ?? "mid"] ?? 1) - (LEVEL_ORDER[b.level ?? "mid"] ?? 1) || a.title.localeCompare(b.title, locale));
    return { id: area, title: areaNames[area][locale], sets, questionCount: sets.reduce((sum, set) => sum + set.questions.length, 0) };
  }).filter((topic) => topic.sets.length > 0);
  built.set(posts, topics);
  return topics;
}

// Mục lục Phỏng vấn (không có đáp án): chủ đề → bộ → tiêu đề câu.
export async function getInterviewCatalog(locale: Locale): Promise<CatalogTopic[]> {
  "use cache";
  cacheLife("max");
  return (await fullCatalog(locale)).map((topic) => ({ ...topic, sets: topic.sets.map((set) => ({ ...set, questions: set.questions.map(({ id, slug, title, level }) => ({ id, slug, title, level })) })) }));
}

// Chỉ tên các chủ đề (cho ô tìm kiếm ở layout: layout chạy trên mọi trang nên chỉ được đọc thứ thật nhỏ).
export async function getInterviewTopics(locale: Locale): Promise<{ id: string; title: string }[]> {
  "use cache";
  cacheLife("max");
  return (await fullCatalog(locale)).map((topic) => ({ id: topic.id, title: topic.title }));
}

export function questionHref(locale: Locale, topic: string, set: string, question?: string) {
  return localePath(locale, `/interview/${topic}/${set}/${question ? `${question}/` : ""}`);
}

export async function findSet(locale: Locale, topicId: string, setSlug: string) {
  const topic = (await getInterviewCatalog(locale)).find((item) => item.id === topicId);
  const set = topic?.sets.find((item) => item.slug === setSlug);
  return topic && set ? { topic, set } : undefined;
}

// Bản nhẹ của mọi câu (không đáp án) cho Ôn lại và Phỏng vấn thử. Một câu có ở hai bài thì giữ một (lịch ôn tính theo id).
export async function getQuestionDeck(locale: Locale): Promise<QuestionCard[]> {
  "use cache";
  cacheLife("max");
  const seen = new Set<string>();
  const cards: QuestionCard[] = [];
  for (const topic of await getInterviewCatalog(locale)) {
    for (const set of topic.sets) {
      for (const question of set.questions) {
        if (seen.has(question.id)) continue;
        seen.add(question.id);
        cards.push({ id: question.id, title: question.title, level: question.level, area: topic.id, post: set.slug, href: questionHref(locale, topic.id, set.slug, question.slug) });
      }
    }
  }
  return cards;
}

export type RenderedAnswer = { short?: string; details: string };

type Brief = { id: string; slug: string; title: string; level?: QuestionLevel };
export type QuestionPageData = {
  topic: { id: string; title: string };
  set: { slug: string; title: string };
  items: Brief[];
  index: number;
  question: Brief;
  answer: RenderedAnswer;
  nextSet?: { slug: string; title: string };
};

// Dữ liệu một trang câu hỏi, gói nhỏ: danh sách câu của bộ (không đáp án) và đáp án của đúng câu này.
// Trang câu hỏi render theo yêu cầu (không prerender ~3.000 trang lúc build), kết quả cache theo từng câu.
export async function getQuestionPage(locale: Locale, topicId: string, setSlug: string, questionSlug: string): Promise<QuestionPageData | undefined> {
  "use cache";
  cacheLife("max");
  const topic = (await fullCatalog(locale)).find((item) => item.id === topicId);
  const setIndex = topic?.sets.findIndex((item) => item.slug === setSlug) ?? -1;
  const set = topic?.sets[setIndex];
  const index = set?.questions.findIndex((item) => item.slug === questionSlug) ?? -1;
  if (!topic || !set || index === -1) return undefined;
  const brief = ({ id, slug, title, level }: FullQuestion): Brief => ({ id, slug, title, level });
  const next = topic.sets[setIndex + 1];
  return {
    topic: { id: topic.id, title: topic.title },
    set: { slug: set.slug, title: set.title },
    items: set.questions.map(brief),
    index,
    question: brief(set.questions[index]),
    answer: await renderAnswer(set.questions[index].markdown),
    nextSet: next && { slug: next.slug, title: next.title },
  };
}

export async function renderAnswer(markdown: string): Promise<RenderedAnswer> {
  const { short, details } = splitAnswer(markdown);
  const [shortHtml, detailsHtml] = await Promise.all([short ? renderMarkdown(short) : undefined, details ? renderMarkdown(details) : undefined]);
  return { short: shortHtml?.html, details: detailsHtml?.html ?? "" };
}

// Đáp án (HTML) của mọi câu trong một bài, theo id; Ôn lại và Phỏng vấn thử tải khi mở câu của bài đó.
export async function getSetAnswers(locale: Locale, postSlug: string): Promise<Record<string, RenderedAnswer>> {
  "use cache";
  cacheLife("max");
  const post = (await getPostsWithBody(locale)).find((item) => item.slug === postSlug);
  if (!post) return {};
  const entries = await Promise.all(extractInterviews(post.body).map(async (question) => [question.id, await renderAnswer(question.markdown)] as const));
  return Object.fromEntries(entries);
}

export async function interviewTotal(locale: Locale): Promise<number> {
  "use cache";
  cacheLife("max");
  return (await getQuestionDeck(locale)).length;
}
