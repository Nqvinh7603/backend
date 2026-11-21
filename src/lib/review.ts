import { CALLOUT_KINDS, extractCallouts, renderCalloutBody, type CalloutKind, type Level } from "./callouts.mjs";
import type { Locale } from "./i18n";
import { getPosts, postPath, slugOf, type Post } from "./posts";

export type ReviewCard = {
  id: string;
  kind: CalloutKind;
  level?: Level;
  title: string;
  html: string;
  excerpt: string;
  href: string;
  slug: string;
  postTitle: string;
  area?: string;
};

export const KINDS = CALLOUT_KINDS;

// Đoạn trích chữ thường cho thẻ gọn: bỏ code, cú pháp bảng và đánh dấu Markdown.
function excerptOf(markdown: string) {
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, " ");
  // Bảng đọc như một chuỗi ô rời rạc, nên bỏ hẳn; khối chỉ có bảng thì không có đoạn trích.
  return withoutCode
    .replace(/^\s*\|.*$/gm, " ")
    .replace(/[*_`#>]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s*[-+]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);
}

export function calloutsOf(post: Post) {
  return extractCallouts(post.body ?? "");
}

// Mọi khối có loại của một ngôn ngữ, theo thứ tự bài mới nhất trước.
export async function getReviewCards(locale: Locale): Promise<ReviewCard[]> {
  const posts = await getPosts(locale);
  return posts.flatMap((post) =>
    calloutsOf(post).map((callout) => ({
      id: callout.id,
      kind: callout.kind,
      level: callout.level,
      title: callout.title,
      html: renderCalloutBody(callout.markdown),
      excerpt: excerptOf(callout.markdown),
      href: `${postPath(post)}#${callout.id}`,
      slug: slugOf(post),
      postTitle: post.data.title,
      area: post.data.area,
    })),
  );
}

// Kho thẻ cho trang Ôn tập, tải riêng sau khi trang hiện ra: nhúng thẳng hơn 2.500 thẻ vào HTML làm trang nặng ~9 MB.
export async function cardsJson(locale: Locale) {
  const cards = await getReviewCards(locale);
  const slim = cards.map(({ postTitle, ...card }) => ({ ...card, postName: postTitle.split(":")[0] }));
  return new Response(JSON.stringify(slim), { headers: { "Content-Type": "application/json" } });
}
