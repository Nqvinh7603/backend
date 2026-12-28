import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cutTeaser } from "@/features/posts/paywall";
import { isFreeLesson, learnLessons, learnStages, LESSON_COUNTS } from "@shared/data/learn";
import { lessonTarget } from "./gate";

const body = (locale: string, slug: string) => readFileSync(path.resolve(process.cwd(), `../../src/content/learn/${locale}/${slug}.md`), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");

describe("lessons that need Pro", () => {
  it("Given the roadmap, Then stage 1 is free and every later stage opens with three free lessons", () => {
    const [first, ...later] = learnStages;
    expect(first.lessons.every((lesson) => isFreeLesson(lesson.slug))).toBe(true);
    for (const stage of later) expect(stage.lessons.map((lesson) => isFreeLesson(lesson.slug)), stage.id).toEqual(stage.lessons.map((_, index) => index < 3));
    expect(LESSON_COUNTS.total).toBe(learnLessons.length);
    expect(LESSON_COUNTS.free).toBe(first.lessons.length + 3 * later.length);
  });

  it("Given a lesson URL in any shape, Then the gate sees the lesson behind it", () => {
    expect(lessonTarget("/learn/noi-postgresql/")).toEqual({ slug: "noi-postgresql", isPro: true, isTeaser: false });
    expect(lessonTarget("/learn/noi-postgresql/index")).toMatchObject({ isPro: true, isTeaser: false });
    expect(lessonTarget("/learn/noi-postgresql/teaser")).toMatchObject({ isTeaser: true });
    expect(lessonTarget("/learn/ham/")).toMatchObject({ isPro: false });
    expect(lessonTarget("/learn/khong-co/")).toBeNull();
    expect(lessonTarget("/posts/noi-postgresql/")).toBeNull();
  });

  // Phần đầu bài phải đủ để thử, và không được chứa gần hết bài.
  it.each(["vi", "en"])("Given a Pro lesson (%s), Then its preview is a real start but at most 60% of the lesson", (locale) => {
    for (const { slug } of learnLessons.filter((lesson) => !isFreeLesson(lesson.slug))) {
      const cut = cutTeaser(body(locale, slug), "pro");
      expect(cut.teaserWords, slug).toBeGreaterThan(30);
      expect(cut.teaserWords / cut.words, slug).toBeLessThanOrEqual(0.6);
      expect(cut.rest.trim().length, slug).toBeGreaterThan(0);
      expect((cut.teaser.match(/^```/gm) ?? []).length % 2, slug).toBe(0);
    }
  });
});
