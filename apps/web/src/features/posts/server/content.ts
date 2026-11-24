import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cacheLife } from "next/cache";
import type { Locale } from "@shared/lib/i18n";
import { stripVocabMarkdown } from "./vocab";

// Bài viết dùng chung với site Astro cũ: src/content/posts/{vi,en}/<slug>.md ở gốc repo.
// Trong image Docker, CONTENT_DIR trỏ tới bản chép kèm theo.
const CONTENT_DIR = process.env.CONTENT_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../../src/content/posts");

export type Level = "junior" | "mid" | "senior";
export type PostMeta = {
  slug: string;
  locale: Locale;
  title: string;
  description: string;
  date: string;
  updated?: string;
  area?: string;
  level?: Level;
  kind: "concept" | "til" | "practice";
  series?: string;
  tags: string[];
  minutes: number;
};
export type Post = PostMeta & { body: string };

// Tiếng Việt đọc chậm hơn một chút vì chữ có dấu; con số chỉ để ước lượng.
const WORDS_PER_MINUTE = 220;

// Đọc và parse thư mục bài một lần mỗi tiến trình: lúc build, ~3.000 trang phỏng vấn cùng gọi tới đây
// (generateStaticParams, metadata, trang), "use cache" không gộp các lần gọi đang chạy dở nên dễ parse lại nhiều lần.
const parsed = new Map<Locale, Promise<Post[]>>();

// Chỉ nhớ ở bản production: lúc dev sửa file Markdown phải thấy ngay.
function readLocale(locale: Locale): Promise<Post[]> {
  if (process.env.NODE_ENV !== "production") return parseLocale(locale);
  let pending = parsed.get(locale);
  if (!pending) {
    pending = parseLocale(locale);
    parsed.set(locale, pending);
    pending.catch(() => parsed.delete(locale));
  }
  return pending;
}

async function parseLocale(locale: Locale): Promise<Post[]> {
  const dir = path.join(/*turbopackIgnore: true*/ CONTENT_DIR, locale);
  const files = (await fs.readdir(dir)).filter((file) => /^[^_].*\.mdx?$/.test(file));
  const posts = await Promise.all(
    files.map(async (file) => {
      const raw = await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8");
      const { data, content } = matter(raw);
      if (data.draft) return null;
      const words = stripVocabMarkdown(content).split(/\s+/).filter(Boolean).length;
      const post: Post = {
        slug: file.replace(/\.mdx?$/, ""),
        locale,
        title: String(data.title),
        description: String(data.description ?? ""),
        date: new Date(data.date).toISOString(),
        updated: data.updated ? new Date(data.updated).toISOString() : undefined,
        area: data.area,
        level: data.level,
        kind: data.kind ?? "concept",
        series: data.series,
        tags: data.tags ?? [],
        minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
        body: content,
      };
      return post;
    }),
  );
  return posts.filter((post): post is Post => post !== null).sort((a, b) => b.date.localeCompare(a.date));
}

// Bỏ thân bài: danh sách chỉ cần metadata.
function toMeta(post: Post): PostMeta {
  const meta: Partial<Post> = { ...post };
  delete meta.body;
  return meta as PostMeta;
}

export async function getPosts(locale: Locale): Promise<PostMeta[]> {
  "use cache";
  cacheLife("max");
  return (await readLocale(locale)).map(toMeta);
}

export async function getPost(locale: Locale, slug: string): Promise<Post | undefined> {
  "use cache";
  cacheLife("max");
  return (await readLocale(locale)).find((post) => post.slug === slug);
}

// Mọi bài kèm thân Markdown, một lần đọc thư mục: cho các trang gom nội dung nhiều bài
// (Đọc theo chương, Phỏng vấn, Bài tập).
export async function getPostsWithBody(locale: Locale): Promise<Post[]> {
  "use cache";
  cacheLife("max");
  return readLocale(locale);
}

export async function getSlugs(locale: Locale): Promise<string[]> {
  return (await getPosts(locale)).map((post) => post.slug);
}
