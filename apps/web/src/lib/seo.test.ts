import { describe, expect, it } from "vitest";
import { absoluteUrl, clampDescription, DESCRIPTION_MAX, normalizeOrigin, pageAlternates, pageMetadata, SITE_URL } from "./seo";

// Đi qua JSON như máy tìm kiếm đọc (và để đọc trường lồng nhau không cần khai kiểu).
const ld = (value: unknown) => JSON.parse(JSON.stringify(value));

describe("địa chỉ site", () => {
  it("Given SITE_URL có hoặc không có dấu / cuối, When chuẩn hoá, Then còn đúng origin", () => {
    expect(normalizeOrigin("https://steelreed.com/")).toBe("https://steelreed.com");
    expect(normalizeOrigin("https://steelreed.com")).toBe("https://steelreed.com");
  });

  it("Given path có hoặc không có / đầu, When dựng URL tuyệt đối, Then ghép đúng một dấu /", () => {
    expect(absoluteUrl("/posts/a/")).toBe(`${SITE_URL}/posts/a/`);
    expect(absoluteUrl("posts/a/")).toBe(`${SITE_URL}/posts/a/`);
  });
});

describe("clampDescription", () => {
  it("Given mô tả ngắn, When cắt, Then giữ nguyên (gộp khoảng trắng)", () => {
    expect(clampDescription("  Một   câu  ngắn. ")).toBe("Một câu ngắn.");
  });

  it("Given mô tả dài 300 ký tự, When cắt, Then ≤ 160 ký tự, kết thúc bằng … ở ranh giới từ", () => {
    const text = Array.from({ length: 60 }, (_, index) => `từ${index}`).join(" ");
    const clamped = clampDescription(text);
    expect(clamped.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(clamped.endsWith("…")).toBe(true);
    expect(text.startsWith(clamped.slice(0, -1))).toBe(true);
    expect(clamped.at(-2)).not.toBe(" ");
  });
});

describe("pageMetadata", () => {
  it("Given trang tiếng Anh, When dựng metadata, Then canonical là bản en, hreflang đủ vi/en/x-default, og:locale có bản thay thế", () => {
    const meta = pageMetadata({ locale: "en", path: "/posts/", title: "Posts", description: "All posts", siteName: "Backend Notebook" });
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/en/posts/`);
    expect(meta.alternates?.languages).toEqual({ vi: `${SITE_URL}/posts/`, en: `${SITE_URL}/en/posts/`, "x-default": `${SITE_URL}/posts/` });
    const og = ld(meta.openGraph);
    expect(og).toMatchObject({ type: "website", locale: "en_US", alternateLocale: ["vi_VN"], siteName: "Backend Notebook", url: `${SITE_URL}/en/posts/` });
    expect(og.images[0]).toMatchObject({ url: `${SITE_URL}/covers/og/en/_site.png`, width: 1200, height: 630 });
    expect(ld(meta.twitter).card).toBe("summary_large_image");
  });

  it("Given bài viết, When dựng metadata, Then og:type article kèm ngày và ảnh bìa riêng", () => {
    const meta = pageMetadata({ locale: "vi", path: "/posts/a/", title: "A", description: "B", siteName: "S", image: { url: "/covers/og/vi/a.png", alt: "A" }, article: { publishedTime: "2026-01-01", modifiedTime: "2026-01-02" } });
    const og = ld(meta.openGraph);
    expect(og).toMatchObject({ type: "article", publishedTime: "2026-01-01", modifiedTime: "2026-01-02", locale: "vi_VN", alternateLocale: ["en_US"] });
    expect(og.images[0].url).toBe(`${SITE_URL}/covers/og/vi/a.png`);
  });

  it("Given trang chủ với absoluteTitle, When dựng, Then title không theo mẫu của layout", () => {
    expect(pageMetadata({ locale: "vi", path: "/", title: "Site · việc", absoluteTitle: true, description: "d", siteName: "S" }).title).toEqual({ absolute: "Site · việc" });
    expect(pageAlternates("vi", "/")?.canonical).toBe(`${SITE_URL}/`);
  });
});
