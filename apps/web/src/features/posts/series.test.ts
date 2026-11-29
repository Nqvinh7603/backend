import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { looksLikeSeriesLine, parseSeriesLine, seriesNeighbors, splitSeriesLine, type SeriesNav } from "./series";

describe("parseSeriesLine", () => {
  it("given a Vietnamese series line, when parsing, then name, ordered entries and current index come out", () => {
    const series = parseSeriesLine("> Cụm bài **Backend thời AI**: [1. Gọi LLM](/posts/goi-llm) · **2. Chi phí LLM** · [3. Prompt injection](/posts/prompt-injection/)", "chi-phi");
    expect(series).toEqual({
      name: "Backend thời AI",
      index: 1,
      entries: [
        { slug: "goi-llm", title: "Gọi LLM", isCurrent: false },
        { slug: "chi-phi", title: "Chi phí LLM", isCurrent: true },
        { slug: "prompt-injection", title: "Prompt injection", isCurrent: false },
      ],
    });
  });

  it("given both English forms, when parsing, then links under /en/posts resolve to slugs", () => {
    expect(parseSeriesLine("> **Redis** series: **1. Basics** · [2. Cluster](/en/posts/redis-cluster)", "redis")?.entries.map((e) => e.slug)).toEqual(["redis", "redis-cluster"]);
    expect(parseSeriesLine("> Series **Algo practice**: [1. Trees](/en/posts/trees) · **2. Graphs**", "graphs")).toMatchObject({ name: "Algo practice", index: 1 });
  });

  it("given a line with no current entry, two current entries or a stray part, when parsing, then it is rejected", () => {
    expect(parseSeriesLine("> Cụm bài **X**: [1. A](/posts/a) · [2. B](/posts/b)", "c")).toBeUndefined();
    expect(parseSeriesLine("> Cụm bài **X**: **1. A** · **2. B**", "c")).toBeUndefined();
    expect(parseSeriesLine("> Cụm bài **X**: **1. A** · plain text", "c")).toBeUndefined();
    expect(parseSeriesLine("> Một trích dẫn bình thường", "c")).toBeUndefined();
  });
});

describe("splitSeriesLine", () => {
  it("given a body starting with a series line, when splitting, then the line is removed and the rest kept", () => {
    const body = "\n> Cụm bài **X**: **1. A** · [2. B](/posts/b)\n\n:::summary\nNội dung\n:::\n";
    const { series, body: rest } = splitSeriesLine(body, "a");
    expect(series?.entries).toHaveLength(2);
    expect(rest).toBe("\n\n\n:::summary\nNội dung\n:::\n");
  });

  it("given a series-like line further down or an ordinary quote first, when splitting, then the body is untouched", () => {
    const body = "> Trích dẫn\n\n> Cụm bài **X**: **1. A** · [2. B](/posts/b)\n";
    expect(splitSeriesLine(body, "a")).toEqual({ body });
  });
});

describe("seriesNeighbors", () => {
  it("given the first and the last post, when looking around, then only one side exists", () => {
    const series: SeriesNav = { name: "X", index: 0, entries: [{ slug: "a", title: "A", isCurrent: true }, { slug: "b", title: "B", isCurrent: false }] };
    expect(seriesNeighbors(series)).toEqual({ prev: undefined, next: { slug: "b", title: "B", isCurrent: false, number: 2 } });
    expect(seriesNeighbors({ ...series, index: 1 }).next).toBeUndefined();
  });
});

// Nội dung thật: mọi dòng cụm bài parse được, mọi bài trong một cụm cùng thứ tự, bài vi và en cùng thứ tự.
const CONTENT = path.join(__dirname, "../../../../../src/content/posts");
const LOCALES = ["vi", "en"] as const;
type Found = { slug: string; series: SeriesNav };

function readSeries(locale: string): { found: Found[]; broken: string[] } {
  const dir = path.join(CONTENT, locale);
  const found: Found[] = [];
  const broken: string[] = [];
  for (const file of fs.readdirSync(dir).filter((name) => /^[^_].*\.mdx?$/.test(name))) {
    const { data, content } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
    if (data.draft) continue;
    const slug = file.replace(/\.mdx?$/, "");
    const { series } = splitSeriesLine(content, slug);
    if (series) found.push({ slug, series });
    else if (looksLikeSeriesLine(content)) broken.push(`${locale}/${file}`);
  }
  return { found, broken };
}

const order = (series: SeriesNav) => series.entries.map((entry) => entry.slug).join(" → ");

describe("series lines in content", () => {
  const byLocale = Object.fromEntries(LOCALES.map((locale) => [locale, readSeries(locale)]));

  it("given every post, when its first line looks like a series line, then it parses", () => {
    expect(LOCALES.flatMap((locale) => byLocale[locale].broken)).toEqual([]);
    expect(byLocale.vi.found.length).toBeGreaterThan(50);
  });

  it("given a series, when comparing its posts, then every member lists the same order and carries the line", () => {
    const problems: string[] = [];
    for (const locale of LOCALES) {
      const { found } = byLocale[locale];
      const bySlug = new Map(found.map((item) => [item.slug, item]));
      for (const item of found) {
        for (const entry of item.series.entries) {
          const other = bySlug.get(entry.slug);
          if (!other) problems.push(`${locale}/${item.slug}: links ${entry.slug}, which has no series line`);
          else if (other.series.name !== item.series.name) problems.push(`${locale}/${item.slug}: ${entry.slug} is in "${other.series.name}", not "${item.series.name}"`);
          else if (order(other.series) !== order(item.series)) problems.push(`${locale}/${item.slug} [${order(item.series)}] ≠ ${entry.slug} [${order(other.series)}]`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("given a post in both languages, when comparing, then both list the same order", () => {
    const en = new Map(byLocale.en.found.map((item) => [item.slug, item]));
    const problems = byLocale.vi.found.flatMap((vi) => {
      const other = en.get(vi.slug);
      if (!other) return [`en/${vi.slug}: missing series line`];
      return order(other.series) === order(vi.series) ? [] : [`${vi.slug}: vi [${order(vi.series)}] ≠ en [${order(other.series)}]`];
    });
    expect(problems).toEqual([]);
  });
});
