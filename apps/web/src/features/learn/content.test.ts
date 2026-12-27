import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { learnStages } from "@shared/data/learn";
import { blocksOf, prepareLesson, splitAtMarks, traceKey } from "./blocks";

// Bài học trong src/content/learn. scripts/learn/check.mjs chạy thật từng khối code; ở đây chỉ giữ những gì trang cần để dựng được bài.
const ROOT = path.join(__dirname, "../../../../../src/content/learn");
const EXERCISES = path.join(__dirname, "../../../../api/src/main/resources/exercises");
const SQL_EXERCISES = path.join(__dirname, "../../../../../src/content/sql-practice/exercises");
const LABELS = { result: "R", error: "E", input: "I", practiceHeading: "Tự làm" };

const entries = learnStages.flatMap((stage) => stage.lessons);
const files = (locale: string) => fs.readdirSync(path.join(ROOT, locale)).filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3)).sort();
const read = (locale: string, slug: string) => matter(fs.readFileSync(path.join(ROOT, locale, `${slug}.md`), "utf8"));
const written = files("vi");

describe("learn lessons", () => {
  it("Given every lesson file, Then it is on the path once and exists in both languages", () => {
    const slugs = entries.map((entry) => entry.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(files("en")).toEqual(written);
    expect(written.filter((slug) => !slugs.includes(slug))).toEqual([]);
  });

  it.each(written)("Given %s, Then both languages have title, goal and the same runnable code count, and every trace has its data", (slug) => {
    const pages = ["vi", "en"].map((locale) => read(locale, slug));
    for (const page of pages) {
      expect(page.data.title).toBeTruthy();
      expect(page.data.goal).toBeTruthy();
      expect(page.data.minutes).toBeGreaterThan(0);
      for (const block of blocksOf(page.content).filter((item) => item.mode === "trace")) {
        const steps = JSON.parse(fs.readFileSync(path.join(ROOT, "traces", `${traceKey(block)}.json`), "utf8"));
        expect(steps.length).toBeGreaterThan(1);
      }
    }
    const modes = pages.map((page) => blocksOf(page.content).map((block) => block.mode).filter(Boolean));
    expect(modes[1]).toEqual(modes[0]);
  });

  it("Given a lesson with an exercise, Then the exercise exists and is free, so the lesson can be finished without paying", () => {
    for (const entry of entries.filter((item) => written.includes(item.slug))) {
      if (entry.exercise?.startsWith("hoc-")) expect(fs.readFileSync(path.join(EXERCISES, entry.exercise, "exercise.properties"), "utf8"), entry.slug).toMatch(/^access=free$/m);
      if (entry.sql?.startsWith("learn-")) expect(matter(fs.readFileSync(path.join(SQL_EXERCISES, `${entry.sql}.md`), "utf8")).data.access, entry.slug).toBe("free");
    }
  });
});

describe("prepareLesson", () => {
  const body = 'Mở đầu\n\n```java run stdin="An"\nIO.println(1 < 2);\n```\n\n```output\na < b\n```\n\n## Tự làm\n\nĐề\n\n## Phỏng vấn hỏi gì\n\nCâu\n';

  it("Given run and output blocks, Then the output is escaped and sits with its input", () => {
    const { text } = prepareLesson(body, LABELS, false);
    expect(text).toContain("a &lt; b");
    expect(text).toContain("<pre>An</pre>");
    expect(text).not.toContain("data-lesson-part");
  });

  it("Given a block of a named file, Then the name is its title, without the package folders every file shares", () => {
    const { text } = prepareLesson('```java file="src/main/java/com/example/expenses/expense/Expense.java"\nint a;\n```\n', LABELS, false);
    expect(text).toContain('```java title="src/main/java/…/expense/Expense.java"\nint a;');
  });

  it("Given an exercise, Then its card goes to the end of Your turn, before the next heading", () => {
    const { text } = prepareLesson(body, LABELS, true);
    expect(text.indexOf("Đề")).toBeLessThan(text.indexOf("data-lesson-part"));
    expect(text.indexOf("data-lesson-part")).toBeLessThan(text.indexOf("## Phỏng vấn hỏi gì"));
    expect(splitAtMarks('<p>a</p><div data-lesson-part="practice"></div><p>b</p>')).toEqual(["<p>a</p>", { mark: "practice" }, "<p>b</p>"]);
  });
});
