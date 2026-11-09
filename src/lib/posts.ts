import { getCollection, type CollectionEntry } from "astro:content";
import { localePath, otherLocale, type Locale } from "./i18n";

export type Post = CollectionEntry<"posts">;

const WORDS_PER_MINUTE = 220;

export function slugOf(post: Post) {
  return post.id.split("/")[1];
}

export function localeOf(post: Post) {
  return post.id.split("/")[0] as Locale;
}

export function postPath(post: Post) {
  return localePath(localeOf(post), `/posts/${slugOf(post)}/`);
}

function newestFirst(a: Post, b: Post) {
  return b.data.date.getTime() - a.data.date.getTime() || slugOf(a).localeCompare(slugOf(b));
}

// Bài nháp chỉ hiện khi chạy dev. Bài cùng ngày xếp theo slug để thứ tự ổn định giữa các lần build.
export async function getPosts(locale: Locale) {
  const posts = await getCollection("posts", (post) => post.id.startsWith(`${locale}/`) && (import.meta.env.DEV || !post.data.draft));
  return posts.sort(newestFirst);
}

// Trang danh sách gồm bài của ngôn ngữ đó, cộng bài chỉ viết bằng ngôn ngữ kia để không trang nào bị trống.
export async function getListing(locale: Locale) {
  const [own, other] = await Promise.all([getPosts(locale), getPosts(otherLocale(locale))]);
  const translated = new Set(own.map(slugOf));
  return [...own, ...other.filter((post) => !translated.has(slugOf(post)))].sort(newestFirst);
}

export function getTags(posts: Post[]) {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.data.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function readingMinutes(post: Post) {
  const words = post.body?.trim().split(/\s+/).length ?? 0;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

export async function getPostPaths(locale: Locale) {
  const posts = await getPosts(locale);
  return posts.map((post, index) => ({
    params: { slug: slugOf(post) },
    props: { locale, post, newer: posts[index - 1], older: posts[index + 1] },
  }));
}

export async function getTagPaths(locale: Locale) {
  const posts = await getListing(locale);
  return getTags(posts).map(({ tag }) => ({
    params: { tag },
    props: { locale, tag, posts: posts.filter((post) => post.data.tags.includes(tag)) },
  }));
}
