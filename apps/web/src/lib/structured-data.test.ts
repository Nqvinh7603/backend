import { describe, expect, it } from "vitest";
import { SITE_URL } from "./seo";
import { articleJsonLd, breadcrumbJsonLd, definedTermSetJsonLd, learningResourceJsonLd, personJsonLd, serializeJsonLd, websiteJsonLd } from "./structured-data";

// Đi qua JSON như máy tìm kiếm đọc (và để đọc trường lồng nhau không cần khai kiểu).
const ld = (value: unknown) => JSON.parse(JSON.stringify(value));

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const absolute = (value: unknown) => typeof value === "string" && value.startsWith(`${SITE_URL}/`);

const post = {
  locale: "en" as const,
  slug: "redis-cache",
  title: "Redis cache patterns",
  description: "Cache-aside, write-through and how to avoid a stampede.",
  date: "2026-01-02T00:00:00.000Z",
  updated: "2026-02-03T00:00:00.000Z",
  tags: ["redis", "cache"],
  image: "/covers/og/en/redis-cache.png",
  author: "Nguyen Quang Vinh",
  siteName: "SteelReed",
};

describe("JSON-LD bài viết", () => {
  it("Given một bài tiếng Anh, When dựng TechArticle, Then đủ trường Google cần, URL tuyệt đối, đúng ngôn ngữ", () => {
    const data = ld(articleJsonLd(post));
    expect(data["@context"]).toBe("https://schema.org");
    expect(data["@type"]).toBe("TechArticle");
    expect(data.headline).toBe(post.title);
    expect(data.description).toBe(post.description);
    expect(data.datePublished).toMatch(ISO);
    expect(data.dateModified).toBe(post.updated);
    expect(data.inLanguage).toBe("en");
    expect(data.url).toBe(`${SITE_URL}/en/posts/redis-cache/`);
    expect(data.mainEntityOfPage["@id"]).toBe(data.url);
    expect(data.image).toMatchObject({ "@type": "ImageObject", width: 1200, height: 630 });
    expect(data.image.url).toBe(`${SITE_URL}/covers/og/en/redis-cache.png`);
    expect(data.author).toMatchObject({ "@type": "Person", name: post.author });
    expect(absolute(data.author.url)).toBe(true);
    expect(data.publisher).toMatchObject({ "@type": "Organization", name: "SteelReed", url: `${SITE_URL}/` });
    expect(data.publisher.logo).toMatchObject({ "@type": "ImageObject", url: `${SITE_URL}/icons/icon-512.png`, width: 512, height: 512 });
    expect(data.keywords).toBe("redis, cache");
  });

  it("Given bài chưa từng sửa và tiêu đề quá 110 ký tự, When dựng, Then dateModified = datePublished và headline bị cắt", () => {
    const data = ld(articleJsonLd({ ...post, locale: "vi", updated: undefined, title: "x".repeat(130) }));
    expect(data.dateModified).toBe(post.date);
    expect(data.headline.length).toBeLessThanOrEqual(110);
    expect(data.url).toBe(`${SITE_URL}/posts/redis-cache/`);
    expect(data.inLanguage).toBe("vi");
  });
});

describe("JSON-LD khác", () => {
  it("Given ba mức, When dựng BreadcrumbList, Then vị trí đánh từ 1 và item là URL tuyệt đối theo locale", () => {
    const data = ld(breadcrumbJsonLd("en", [
      { name: "Home", path: "/" },
      { name: "Posts", path: "/posts/" },
      { name: "Redis", path: "/posts/redis-cache/" },
    ]));
    type Item = { "@type": string; position: number; item: string };
    const items: Item[] = data.itemListElement;
    expect(data["@type"]).toBe("BreadcrumbList");
    expect(items.map((item) => item.position)).toEqual([1, 2, 3]);
    expect(items[0].item).toBe(`${SITE_URL}/en/`);
    expect(items.every((item) => item["@type"] === "ListItem" && absolute(item.item))).toBe(true);
  });

  it("Given trang chủ, When dựng WebSite, Then có SearchAction với biến search_term_string khớp query-input", () => {
    const data = ld(websiteJsonLd("vi", { name: "SteelReed", description: "Mô tả" }));
    expect(data["@type"]).toBe("WebSite");
    expect(data.name).toBe("SteelReed");
    expect(data.publisher).toMatchObject({ "@type": "Organization", name: "SteelReed" });
    expect(data.url).toBe(`${SITE_URL}/`);
    expect(data.potentialAction["@type"]).toBe("SearchAction");
    expect(data.potentialAction.target.urlTemplate).toBe(`${SITE_URL}/posts/?q={search_term_string}`);
    expect(data.potentialAction["query-input"]).toBe("required name=search_term_string");
  });

  it("Given hồ sơ tác giả, When dựng Person, Then @id trùng với author của bài và ảnh là URL tuyệt đối", () => {
    const person = ld(personJsonLd("en", { name: "Nguyen Quang Vinh", image: "/about/avatar.webp", sameAs: ["https://github.com/x"] }));
    const article = ld(articleJsonLd(post));
    expect(person["@type"]).toBe("Person");
    expect(person["@id"]).toBe(article.author["@id"]);
    expect(person.image).toBe(`${SITE_URL}/about/avatar.webp`);
    expect(person.sameAs).toEqual(["https://github.com/x"]);
  });

  it("Given bộ từ vựng, When dựng DefinedTermSet, Then có url, tên, ngôn ngữ và thuật ngữ (nếu có) trỏ về bộ", () => {
    const data = ld(definedTermSetJsonLd("en", { name: "Vocabulary", description: "Terms", path: "/vocab/", terms: [{ name: "idempotency", description: "same result when repeated" }] }));
    expect(data["@type"]).toBe("DefinedTermSet");
    expect(data.url).toBe(`${SITE_URL}/en/vocab/`);
    expect(data.hasDefinedTerm[0]).toMatchObject({ "@type": "DefinedTerm", name: "idempotency", inDefinedTermSet: `${data.url}#terms` });
  });
});

describe("serializeJsonLd", () => {
  it("Given chuỗi có </script> và &, When nhúng vào trang, Then không đóng thẻ sớm mà JSON.parse vẫn ra đúng giá trị", () => {
    const value = { headline: "</script><script>alert(1)</script> & <!--" };
    const text = serializeJsonLd(value);
    expect(text).not.toMatch(/[<>&]/);
    expect(JSON.parse(text)).toEqual(value);
  });
});

describe("learningResourceJsonLd", () => {
  it("Given an exercise preview in English, When built, Then it is a LearningResource with an absolute /en URL, language, level and duration", () => {
    const data = ld(learningResourceJsonLd({ locale: "en", path: "/practice/sql/top-users/", name: "Top users", description: "Find the top users.", resourceType: "Exercise", level: "Easy", keywords: ["SQL", "users"], minutes: 10, siteName: "SteelReed" }));
    expect(data["@type"]).toBe("LearningResource");
    expect(data.url).toBe(`${SITE_URL}/en/practice/sql/top-users/`);
    expect(data.inLanguage).toBe("en");
    expect(data.learningResourceType).toBe("Exercise");
    expect(data.educationalLevel).toBe("Easy");
    expect(data.timeRequired).toBe("PT10M");
    expect(data.keywords).toBe("SQL, users");
    expect(absolute(data.publisher.url)).toBe(true);
  });
});

