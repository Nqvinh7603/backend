import { coreSlugs, isCoreNode, stages, type RoadmapNode, type RoadmapStage } from "../data/roadmap";
import { renderCalloutBody } from "./callouts.mjs";
import type { Locale } from "./i18n";
import { getPosts, slugOf } from "./posts";

export type SummaryItem = { slug: string; title: string; html: string; diagram?: string; isCore: boolean };
export type SummaryNode = { node: RoadmapNode; isCore: boolean; items: SummaryItem[] };
export type SummaryChapter = { stage: RoadmapStage; number: number; title: string; nodes: SummaryNode[] };

// Khối :::summary ("Nhớ nhanh") của mọi bài, xếp theo roadmap: mỗi chặng là một chương. Bài nằm ở nhiều chủ đề chỉ hiện ở chỗ đầu tiên.
// Dùng chung cho trang Tóm tắt và Sách tóm tắt.
export async function getSummaryChapters(locale: Locale): Promise<SummaryChapter[]> {
  const posts = new Map((await getPosts(locale)).map((post) => [slugOf(post), post]));
  const seen = new Set<string>();
  return stages
    .map((stage) => ({
      stage,
      // "1. Java cơ bản" → "Java cơ bản"; số chương đánh lại sau khi lọc.
      title: stage.title[locale].replace(/^\d+\.\s*/, ""),
      nodes: stage.nodes
        .map((node) => ({
          node,
          isCore: isCoreNode(node),
          items: node.posts.flatMap((slug) => {
            const post = posts.get(slug);
            const summary = post?.body && /^:::summary\n([\s\S]*?)\n:::$/m.exec(post.body)?.[1];
            // Sơ đồ tóm tắt ngay sau khối Nhớ nhanh (nếu bài có) để nhìn hình trước, đọc ý sau.
            const diagram = post?.body && /^:::summary\n[\s\S]*?\n:::\n+\*\*(?:Sơ đồ tóm tắt|At a glance):\*\*\n+(```mermaid\n[\s\S]*?\n```)/m.exec(post.body)?.[1];
            if (!post || !summary || seen.has(slug)) return [];
            seen.add(slug);
            return [{ slug, title: post.data.title, html: renderCalloutBody(summary), diagram: diagram ? renderCalloutBody(diagram) : undefined, isCore: coreSlugs.has(slug) }];
          }),
        }))
        .filter((entry) => entry.items.length > 0),
    }))
    .filter((chapter) => chapter.nodes.length > 0)
    .map((chapter, index) => ({ ...chapter, number: index + 1 }));
}

export const chapterItems = (chapter: SummaryChapter) => chapter.nodes.flatMap((entry) => entry.items);
