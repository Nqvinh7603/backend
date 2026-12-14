import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { stages } from "@shared/data/roadmap";
import overrides from "./cover-overrides.json";
import { resolvePostCover } from "./covers";

// Card và og:image của mọi bài phải trỏ vào file có thật. CI vẽ bìa (scripts/build-post-covers.mjs) ngay trước bước test,
// nên ở CI test này bắt bài mà script không vẽ được bìa; ở máy, nó nhắc chạy script sau khi thêm bài.
const root = path.join(__dirname, "../../..");
const content = path.join(root, "../../src/content/posts");
const custom: Record<string, string> = overrides;

const stageByPost = new Map<string, string>();
for (const stage of stages) for (const node of stage.nodes) for (const slug of node.posts) if (!stageByPost.has(slug)) stageByPost.set(slug, stage.id);

function publishedPosts(locale: string) {
  return fs
    .readdirSync(path.join(content, locale))
    .filter((file) => /^[^_].*\.mdx?$/.test(file))
    .map((file) => ({ slug: file.replace(/\.mdx?$/, ""), data: matter(fs.readFileSync(path.join(content, locale, file), "utf8")).data }))
    .filter((post) => !post.data.draft);
}

describe("post covers", () => {
  for (const locale of ["vi", "en"]) {
    it(`given every ${locale} post, when looking for its cover, then the SVG (or a custom image) and the og PNG exist`, () => {
      const missing = publishedPosts(locale)
        .map((post) => post.slug)
        .filter((slug) => {
          const card = custom[slug] ? path.join(root, "public", custom[slug]) : path.join(root, "public/covers/posts", locale, `${slug}.svg`);
          return !fs.existsSync(card) || !fs.existsSync(path.join(root, "public/covers/og", locale, `${slug}.png`));
        });
      expect(missing, "chạy: node scripts/build-post-covers.mjs").toEqual([]);
    });

    // Bìa chung (nền xám, sách mở, nhãn "Bài viết") làm lưới /posts/ trông như bản sao (chủ dự án, 14/12/2026).
    it(`given every published ${locale} post, when resolving its cover, then none falls back to the generic cover`, () => {
      const generic = publishedPosts(locale)
        .filter((post) => !custom[post.slug])
        .filter((post) => resolvePostCover({ slug: post.slug, tags: post.data.tags, stageId: stageByPost.get(post.slug), area: post.data.area, coverIcon: post.data.coverIcon }).fallback)
        .map((post) => post.slug);
      expect(generic, "thêm bài vào lộ trình, đặt area, hoặc thêm họ / từ khoá trong features/posts/covers.ts").toEqual([]);
    });
  }
});
