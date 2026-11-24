import "server-only";
import { cacheLife } from "next/cache";
import { getPost, getPostsWithBody, type Level } from "@/features/posts/server/content";
import { CALLOUT_KINDS, renderMarkdown, slugify } from "@/features/posts/server/markdown";
import type { Locale } from "@/lib/i18n";
import type { CardKind, DeckCard, ReviewDeck } from "../deck";

type Callout = { kind: CardKind; level?: Level; title: string; id: string; markdown: string };

const OPEN = /^:::([a-z]+)\[(.+)\](?:\{([^}]*)\})?\s*$/;

// Tách các khối :::tradeoff|pitfall|til|interview[Tiêu đề]{level=…} từ Markdown gốc, giống extractCallouts của site cũ
// (src/lib/callouts.mjs). Id phải tính y hệt (loại + slug tiêu đề) để lịch ôn đã lưu ở bản cũ vẫn khớp thẻ.
export function extractCallouts(markdown: string): Callout[] {
  const callouts: Callout[] = [];
  const lines = markdown.split("\n");
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^(```|~~~)/.test(line)) fence = fence ? null : line.slice(0, 3);
    if (fence) continue;
    const open = OPEN.exec(line);
    if (!open || !(CALLOUT_KINDS as readonly string[]).includes(open[1])) continue;
    const [, kind, title, attributes = ""] = open;
    const level = /level=(junior|mid|senior)/.exec(attributes)?.[1] as Level | undefined;
    const body: string[] = [];
    let inner: string | null = null;
    for (i++; i < lines.length; i++) {
      if (/^(```|~~~)/.test(lines[i])) inner = inner ? null : lines[i].slice(0, 3);
      if (!inner && lines[i].trim() === ":::") break;
      body.push(lines[i]);
    }
    const plainTitle = title.replace(/`|\*\*/g, "");
    callouts.push({ kind: kind as CardKind, level, title: plainTitle, id: `${kind}-${slugify(plainTitle)}`, markdown: body.join("\n").trim() });
  }
  return callouts;
}

// Bộ thẻ của một ngôn ngữ, bài mới trước. Chỉ phần nhẹ (không có đáp án) để trang không nặng: ~2.600 thẻ.
// Hai bài trùng một thẻ (cùng loại, cùng tiêu đề) thì giữ thẻ của bài mới hơn, vì lịch ôn tính theo id.
export async function getReviewDeck(locale: Locale): Promise<ReviewDeck> {
  "use cache";
  cacheLife("max");
  const posts = await getPostsWithBody(locale);
  const seen = new Set<string>();
  const cards: DeckCard[] = [];
  const postTitles: Record<string, string> = {};
  for (const post of posts) {
    for (const callout of extractCallouts(post.body)) {
      if (seen.has(callout.id)) continue;
      seen.add(callout.id);
      postTitles[post.slug] = post.title;
      cards.push({ id: callout.id, kind: callout.kind, level: callout.level, area: post.area, title: callout.title, slug: post.slug });
    }
  }
  return { cards, postTitles };
}

// Đáp án (HTML) của mọi thẻ trong một bài, tải khi mở thẻ của bài đó.
export async function getCardAnswers(locale: Locale, slug: string): Promise<Record<string, string>> {
  "use cache";
  cacheLife("max");
  const post = await getPost(locale, slug);
  if (!post) return {};
  const entries = await Promise.all(extractCallouts(post.body).map(async (callout) => [callout.id, (await renderMarkdown(callout.markdown)).html] as const));
  return Object.fromEntries(entries);
}
