import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cacheLife } from "next/cache";
import { visibilitySets } from "@/features/content/server/visibility";
import { parseContributor } from "@/features/contribute/program";
import type { Access, Visibility } from "@/features/content/status";
import type { Locale } from "@shared/lib/i18n";
import { splitSeriesLine, type SeriesNav } from "../series";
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
  // Trạng thái hiển thị đã tính (frontmatter + quản trị, features/content): "members" là bài cần đăng nhập.
  status?: Visibility;
  featured?: boolean;
  // Truy cập đã tính (frontmatter `access:` + ghi đè của quản trị): free | pro (đọc thử 3 bài/ngày) | pro_only.
  access?: Access;
  // Frontmatter `contributor:` (chương trình đóng góp): tên ghi công dưới bài.
  contributor?: string;
};
// seriesNav: dòng "> Cụm bài …" đầu bài đã parse (features/posts/series.ts); body vẫn giữ nguyên dòng đó, trang bài tự bỏ khi render.
export type Post = PostMeta & { body: string; seriesNav?: SeriesNav };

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
      const slug = file.replace(/\.mdx?$/, "");
      const post: Post = {
        slug,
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
        contributor: parseContributor(data.contributor),
        minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
        body: content,
        seriesNav: splitSeriesLine(content, slug).series,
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
  delete meta.seriesNav;
  return meta as PostMeta;
}

// Bài hiện trong danh sách: bỏ bài ẩn (hay chưa tới giờ đăng), kèm trạng thái và cờ nổi bật.
export async function getPosts(locale: Locale): Promise<PostMeta[]> {
  "use cache";
  cacheLife("max");
  const [posts, vis] = await Promise.all([readLocale(locale), visibilitySets("post", locale)]);
  return posts.filter((post) => !vis.hidden.has(post.slug)).map((post) => ({ ...toMeta(post), status: vis.members.has(post.slug) ? "members" : "published", featured: vis.featured.has(post.slug), access: accessOf(vis, post.slug) }));
}

function accessOf(vis: { pro: Set<string>; proOnly: Set<string> }, slug: string): Access {
  return vis.proOnly.has(slug) ? "pro_only" : vis.pro.has(slug) ? "pro" : "free";
}

// Truy cập đã tính của một bài (trang bài, trang phần đầu bài): proxy.ts quyết định ai nhận bản nào, trang chỉ dựng đúng bản.
export async function getPostAccess(locale: Locale, slug: string): Promise<Access> {
  return accessOf(await visibilitySets("post", locale), slug);
}

// Một bài bất kể trạng thái: trang bài dựng sẵn cả bài ẩn, proxy.ts mới là nơi chặn (404, hay xem trước cho quản trị).
export async function getPost(locale: Locale, slug: string): Promise<Post | undefined> {
  "use cache";
  cacheLife("max");
  return (await readLocale(locale)).find((post) => post.slug === slug);
}

// Mọi bài hiện được kèm thân Markdown (vài MB) cho các hàm gom nội dung nhiều bài (Đọc theo chương, Bài tập, Từ vựng).
// Cố ý KHÔNG "use cache": mục cache của Cache Components được chép vào dữ liệu prerender của từng trang gọi tới,
// và một giá trị cỡ này nhân với ~1.200 trang làm build hết bộ nhớ. Bộ nhớ đệm trong tiến trình (readLocale) là đủ;
// hàm gọi nó tự cache phần kết quả nhỏ của mình (và nhận tag "content-status" qua visibilitySets).
// Kèm access đã tính: thân bài ở đây là cả bài, trang mở cho mọi người phải tự cắt theo access.
export async function getPostsWithBody(locale: Locale): Promise<(Post & { access: Access })[]> {
  const [posts, vis] = await Promise.all([readLocale(locale), visibilitySets("post", locale)]);
  return posts.filter((post) => !vis.hidden.has(post.slug)).map((post) => ({ ...post, access: accessOf(vis, post.slug) }));
}

// Mọi slug (kể cả bài ẩn): generateStaticParams dựng sẵn cả bài ẩn để bật lại là có ngay, không cần build.
export async function getSlugs(locale: Locale): Promise<string[]> {
  return (await readLocale(locale)).map((post) => post.slug);
}
