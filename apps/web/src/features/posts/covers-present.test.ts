import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import overrides from "./cover-overrides.json";

// Card và og:image của mọi bài phải trỏ vào file có thật. CI vẽ bìa (scripts/build-post-covers.mjs) ngay trước bước test,
// nên ở CI test này bắt bài mà script không vẽ được bìa; ở máy, nó nhắc chạy script sau khi thêm bài.
const root = path.join(__dirname, "../../..");
const content = path.join(root, "../../src/content/posts");
const custom: Record<string, string> = overrides;

describe("post covers", () => {
  for (const locale of ["vi", "en"]) {
    it(`given every ${locale} post, when looking for its cover, then the SVG (or a custom image) and the og PNG exist`, () => {
      const missing = fs
        .readdirSync(path.join(content, locale))
        .filter((file) => /^[^_].*\.mdx?$/.test(file) && !matter(fs.readFileSync(path.join(content, locale, file), "utf8")).data.draft)
        .map((file) => file.replace(/\.mdx?$/, ""))
        .filter((slug) => {
          const card = custom[slug] ? path.join(root, "public", custom[slug]) : path.join(root, "public/covers/posts", locale, `${slug}.svg`);
          return !fs.existsSync(card) || !fs.existsSync(path.join(root, "public/covers/og", locale, `${slug}.png`));
        });
      expect(missing, "chạy: node scripts/build-post-covers.mjs").toEqual([]);
    });
  }
});
