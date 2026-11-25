import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { isLevel, splitSections } from "./parse";

// Kiểm nội dung bộ câu hỏi (src/content/interview): đủ hai ngôn ngữ, slug duy nhất toàn bộ, đủ ba mục, liên kết không gãy.
const ROOT = path.join(__dirname, "../../../../../../src/content/interview");
const POSTS = path.join(__dirname, "../../../../../../src/content/posts/vi");

type Entry = { topic: string; slug: string; data: Record<string, unknown>; content: string };

function read(locale: string): Entry[] {
  const dir = path.join(ROOT, locale);
  return fs.readdirSync(dir).flatMap((topic) =>
    fs
      .readdirSync(path.join(dir, topic))
      .filter((file) => /^[^_].*\.md$/.test(file))
      .map((file) => {
        const { data, content } = matter(fs.readFileSync(path.join(dir, topic, file), "utf8"));
        return { topic, slug: file.slice(0, -3), data, content };
      }),
  );
}

const vi = read("vi");
const en = read("en");
const posts = new Set(fs.readdirSync(POSTS).map((file) => file.replace(/\.mdx?$/, "")));

describe("interview knowledge base content", () => {
  it("Given the vi and en trees, Then they hold exactly the same topic/slug pairs", () => {
    const key = (entry: Entry) => `${entry.topic}/${entry.slug}`;
    expect(en.map(key).sort()).toEqual(vi.map(key).sort());
    expect(vi.length).toBeGreaterThan(0);
  });

  it("Given every question, Then its slug is unique across all topics (progress ids are kb-<slug>)", () => {
    const seen = new Map<string, string>();
    for (const entry of vi) {
      expect(seen.get(entry.slug), `${entry.slug} in ${entry.topic} and ${seen.get(entry.slug)}`).toBeUndefined();
      seen.set(entry.slug, entry.topic);
    }
  });

  it("Given every question in both languages, Then frontmatter is valid and the three answer sections are filled", () => {
    for (const entry of [...vi, ...en]) {
      const where = `${entry.topic}/${entry.slug}`;
      expect(typeof entry.data.title === "string" && entry.data.title.trim().endsWith("?"), `${where} title`).toBe(true);
      expect(isLevel(entry.data.level), `${where} level`).toBe(true);
      expect(Number.isInteger(entry.data.order), `${where} order`).toBe(true);
      const sections = splitSections(entry.content);
      expect(sections.short && sections.details && sections.tips, `${where} sections`).toBeTruthy();
    }
  });

  it("Given related questions and posts, Then every link points to something that exists", () => {
    const slugs = new Set(vi.map((entry) => entry.slug));
    for (const entry of vi) {
      for (const related of (entry.data.related as string[] | undefined) ?? []) expect(slugs.has(related), `${entry.slug} related ${related}`).toBe(true);
      for (const post of (entry.data.posts as string[] | undefined) ?? []) expect(posts.has(post), `${entry.slug} post ${post}`).toBe(true);
    }
  });

  it("Given the questions, Then none mentions course material or the source posts", () => {
    for (const entry of [...vi, ...en]) expect(/\b(slides?|ronin|hỏi dân it)\b/i.test(entry.content), `${entry.topic}/${entry.slug}`).toBe(false);
  });

  it("Given each topic, Then it has an _index.md with a title and description in both languages", () => {
    for (const locale of ["vi", "en"]) {
      for (const topic of fs.readdirSync(path.join(ROOT, locale))) {
        const { data } = matter(fs.readFileSync(path.join(ROOT, locale, topic, "_index.md"), "utf8"));
        expect(Boolean(data.title && data.description), `${locale}/${topic}`).toBe(true);
      }
    }
  });
});
