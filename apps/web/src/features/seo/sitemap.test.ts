import { describe, expect, it } from "vitest";
import { SITE_URL } from "@/lib/seo";
import { buildAllChunks, buildSourceChunks, renderSitemapIndex, renderUrlset, type SitemapSource } from "./sitemap";

const source = (name: string, byLocale: Record<"vi" | "en", { path: string; lastmod?: string }[]>): SitemapSource => ({ name, entries: async (locale) => byLocale[locale] });

describe("sitemap: lọc và hreflang", () => {
  it("Given nguồn có trang công khai, trang cần đăng nhập, màn xác thực và noindex, When dựng, Then chỉ còn trang công khai", async () => {
    const paths = ["/posts/a/", "/interview/review/", "/book/", "/login/", "/me/", "/admin/", "/vocab/practice/", "/unsubscribe/", "/vocab/"];
    const chunks = await buildSourceChunks(source("mixed", { vi: paths.map((path) => ({ path })), en: [] }));
    expect(chunks.flatMap((chunk) => chunk.urls.map((url) => url.loc))).toEqual([`${SITE_URL}/posts/a/`, `${SITE_URL}/vocab/`]);
  });

  it("Given bài có cả hai bản, When dựng, Then mỗi URL có hreflang vi, en, x-default (= vi) và loc theo đúng locale", async () => {
    const chunks = await buildSourceChunks(source("posts", { vi: [{ path: "/posts/a/", lastmod: "2026-01-02T00:00:00.000Z" }], en: [{ path: "/posts/a/" }] }));
    const en = chunks.find((chunk) => chunk.locale === "en")!;
    expect(en.file).toBe("posts-en-1.xml");
    expect(en.urls[0].loc).toBe(`${SITE_URL}/en/posts/a/`);
    expect(en.urls[0].alternates).toEqual([
      { hreflang: "vi", href: `${SITE_URL}/posts/a/` },
      { hreflang: "en", href: `${SITE_URL}/en/posts/a/` },
      { hreflang: "x-default", href: `${SITE_URL}/posts/a/` },
    ]);
  });

  it("Given bài chỉ có bản tiếng Anh, When dựng, Then không có hreflang trỏ tới bản tiếng Việt không tồn tại", async () => {
    const chunks = await buildSourceChunks(source("posts", { vi: [], en: [{ path: "/posts/only-en/" }] }));
    expect(chunks).toHaveLength(1);
    expect(chunks[0].urls[0].alternates).toEqual([]);
  });

  it("Given nguồn toàn trang cần đăng nhập, When dựng, Then không sinh file con nào", async () => {
    expect(await buildSourceChunks(source("learning", { vi: [{ path: "/book/" }, { path: "/practice/sql/data/x/" }], en: [{ path: "/book/" }, { path: "/preview/architecture/x/" }] }))).toEqual([]);
  });

  it("Given bản xem trước của mô phỏng, bài tập và lộ trình, When dựng, Then có trong sitemap với hreflang vi, en, x-default", async () => {
    const paths = ["/roadmap/", "/architecture/", "/architecture/cache-aside/", "/project/", "/project/exception-trong-java/", "/practice/sua-ai-bigdecimal-equals/", "/practice/sql/", "/practice/sql/top-users/"];
    const chunks = await buildSourceChunks(source("learning", { vi: paths.map((path) => ({ path })), en: paths.map((path) => ({ path })) }));
    const vi = chunks.find((chunk) => chunk.locale === "vi")!;
    expect(vi.urls.map((url) => url.loc)).toEqual(paths.map((path) => `${SITE_URL}${path}`));
    expect(vi.urls[2].alternates).toEqual([
      { hreflang: "vi", href: `${SITE_URL}/architecture/cache-aside/` },
      { hreflang: "en", href: `${SITE_URL}/en/architecture/cache-aside/` },
      { hreflang: "x-default", href: `${SITE_URL}/architecture/cache-aside/` },
    ]);
  });

  it("Given hai nguồn cùng trả một path, When dựng tất cả, Then path chỉ nằm ở nguồn đứng trước", async () => {
    const chunks = await buildAllChunks([source("vocab", { vi: [{ path: "/vocab/" }], en: [] }), source("pages", { vi: [{ path: "/vocab/" }, { path: "/" }], en: [] })]);
    expect(chunks.map((chunk) => [chunk.file, chunk.urls.map((url) => url.loc)])).toEqual([
      ["vocab-vi-1.xml", [`${SITE_URL}/vocab/`]],
      ["pages-vi-1.xml", [`${SITE_URL}/`]],
    ]);
  });
});

describe("sitemap: mở rộng", () => {
  it("Given 12.001 bài mỗi ngôn ngữ và file con 5.000 URL, When dựng, Then 3 file mỗi ngôn ngữ, không mất URL nào", async () => {
    const many = Array.from({ length: 12_001 }, (_, index) => ({ path: `/posts/p${index}/` }));
    const chunks = await buildSourceChunks(source("posts", { vi: many, en: many }), 5000);
    expect(chunks.map((chunk) => chunk.file)).toEqual(["posts-vi-1.xml", "posts-vi-2.xml", "posts-vi-3.xml", "posts-en-1.xml", "posts-en-2.xml", "posts-en-3.xml"]);
    expect(chunks.reduce((sum, chunk) => sum + chunk.urls.length, 0)).toBe(24_002);
    expect(Math.max(...chunks.map((chunk) => chunk.urls.length))).toBe(5000);
  });
});

describe("sitemap: XML", () => {
  it("Given các file con, When dựng chỉ mục, Then mỗi file một <sitemap> với loc tuyệt đối và lastmod mới nhất", async () => {
    const chunks = await buildSourceChunks(source("posts", { vi: [{ path: "/posts/a/", lastmod: "2026-01-01T00:00:00.000Z" }, { path: "/posts/b/", lastmod: "2026-03-01T00:00:00.000Z" }], en: [] }));
    const xml = renderSitemapIndex(chunks);
    expect(xml).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain(`<sitemap><loc>${SITE_URL}/sitemaps/posts-vi-1.xml</loc><lastmod>2026-03-01T00:00:00.000Z</lastmod></sitemap>`);
  });

  it("Given URL có ký tự đặc biệt, When dựng urlset, Then escape XML và khai báo namespace xhtml", () => {
    const xml = renderUrlset([{ loc: `${SITE_URL}/posts/a&b/`, alternates: [{ hreflang: "vi", href: `${SITE_URL}/posts/a&b/` }] }]);
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(xml).toContain(`<loc>${SITE_URL}/posts/a&amp;b/</loc>`);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="vi" href="${SITE_URL}/posts/a&amp;b/"/>`);
    expect(xml).not.toContain("a&b");
  });
});
