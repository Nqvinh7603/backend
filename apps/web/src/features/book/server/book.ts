import "server-only";
import { cacheLife } from "next/cache";
import { getPostInterviewLinks } from "@/features/interview/server/catalog";
import { getPostsWithBody } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import type { Locale } from "@/lib/i18n";
import { coreSlugs, isCoreNode, stages } from "@shared/data/roadmap";
import { escapeMarkdown, isEmptySheet, publicSheet, type Sheet } from "./sheet";

// Sách tóm tắt: mỗi chặng lộ trình là một chương, mỗi bài in lại trang "Tóm tắt 1 trang" của nó.
// Bài nằm ở nhiều chủ đề chỉ hiện ở chỗ đầu tiên; chặng chưa có bài nào thì bỏ, số chương đánh lại.

export type BookPost = { slug: string; title: string; isCore: boolean };
export type BookNode = { id: string; title: string; isCore: boolean; posts: BookPost[] };
export type BookChapter = { id: string; number: number; title: string; goal: string; level: "junior" | "mid" | "senior"; nodes: BookNode[]; postCount: number };
// Cùng hình dạng với Sheet nhưng mọi chuỗi đã là HTML.
export type RenderedSheet = Sheet;

export async function getBookChapters(locale: Locale): Promise<BookChapter[]> {
  "use cache";
  cacheLife("max");
  const posts = new Map((await getPostsWithBody(locale)).map((post) => [post.slug, post]));
  const seen = new Set<string>();
  return stages
    .map((stage) => ({
      id: stage.id,
      title: stage.title[locale].replace(/^\d+\.\s*/, ""),
      goal: stage.goal[locale],
      level: stage.level,
      nodes: stage.nodes
        .map((node) => ({
          id: node.id,
          title: node.title[locale],
          isCore: isCoreNode(node),
          posts: node.posts.flatMap((slug) => {
            const post = posts.get(slug);
            if (!post || seen.has(slug) || isEmptySheet(publicSheet(post))) return [];
            seen.add(slug);
            return [{ slug, title: post.title, isCore: coreSlugs.has(slug) }];
          }),
        }))
        .filter((node) => node.posts.length > 0),
    }))
    .filter((chapter) => chapter.nodes.length > 0)
    .map((chapter, index) => ({ ...chapter, number: index + 1, postCount: chapter.nodes.reduce((sum, node) => sum + node.posts.length, 0) }));
}

async function toHtml(markdown: string) {
  return (await renderMarkdown(markdown)).html;
}

// Câu hỏi phỏng vấn đã chuyển sang bộ câu hỏi riêng: bài không còn khối :::interview thì lấy ba câu ghi bài này làm nguồn.
async function withInterview(locale: Locale, slug: string, sheet: Sheet): Promise<Sheet> {
  if (sheet.interview.length > 0) return sheet;
  const { questions } = await getPostInterviewLinks(locale, slug, 3);
  return { ...sheet, interview: questions.map((question) => ({ question: escapeMarkdown(question.title) })) };
}

async function renderSheet(sheet: Sheet): Promise<RenderedSheet> {
  const optional = (markdown?: string) => (markdown ? toHtml(markdown) : Promise.resolve(undefined));
  const [sections, remember, interview, pitfalls] = await Promise.all([
    Promise.all(sheet.sections.map(async (section) => ({ title: section.title, lead: await optional(section.lead), visual: await optional(section.visual) }))),
    Promise.all(sheet.remember.map(toHtml)),
    Promise.all(sheet.interview.map(async (item) => ({ question: await toHtml(item.question), answer: await optional(item.answer) }))),
    Promise.all(sheet.pitfalls.map(toHtml)),
  ]);
  return { sections, remember, interview, pitfalls };
}

// Trang tóm tắt đã render của mọi bài trong một chương, theo slug.
export async function getChapterSheets(locale: Locale, chapterId: string): Promise<Record<string, RenderedSheet>> {
  "use cache";
  cacheLife("max");
  const chapter = (await getBookChapters(locale)).find((item) => item.id === chapterId);
  if (!chapter) return {};
  const posts = new Map((await getPostsWithBody(locale)).map((post) => [post.slug, post]));
  const chapterPosts = chapter.nodes.flatMap((node) => node.posts.flatMap(({ slug }) => posts.get(slug) ?? []));
  const sheets = await Promise.all(chapterPosts.map(async (post) => [post.slug, await renderSheet(await withInterview(locale, post.slug, publicSheet(post)))] as const));
  return Object.fromEntries(sheets);
}
