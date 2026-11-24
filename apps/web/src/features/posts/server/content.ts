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

// Bản production nhớ mãi; lúc dev nhớ 2 giây để sửa file Markdown là thấy ngay.
const parsedAt = new Map<Locale, number>();
function readLocale(locale: Locale): Promise<Post[]> {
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

// Mọi bài kèm thân Markdown (vài MB) cho các hàm gom nội dung nhiều bài (Đọc theo chương, Phỏng vấn, Bài tập).
// Cố ý KHÔNG "use cache": mục cache của Cache Components được chép vào dữ liệu prerender của từng trang gọi tới,
// và một giá trị cỡ này nhân với ~1.200 trang làm build hết bộ nhớ. Bộ nhớ đệm trong tiến trình (readLocale) là đủ;
// hàm gọi nó tự cache phần kết quả nhỏ của mình.
export function getPostsWithBody(locale: Locale): Promise<Post[]> {
  return readLocale(locale);
}

export async function getSlugs(locale: Locale): Promise<string[]> {
  return (await getPosts(locale)).map((post) => post.slug);
}
