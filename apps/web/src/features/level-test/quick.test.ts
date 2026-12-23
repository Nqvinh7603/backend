import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { wrongReason } from "@/features/interview/deck";
import { compareQuestions, isLevel, parseQuiz } from "@/features/interview/server/parse";
import { formatQuickResult, gradeQuick, parseQuickResult, parseSavedPicks, pickQuickSet, QUICK_TOPICS, QUICK_TOTAL, quickResultPath, toQuickQuestion, type QuickCandidate, type QuickQuestion } from "./quick";
import { LEVEL_TEST_AREAS } from "./scoring";

const ROOT = path.join(__dirname, "../../../../../src/content/interview");

// Kho câu thật trong Git (chưa tính ghi đè ở trang quản trị), kèm access để kiểm bộ đề chỉ có câu free.
function content(lang: "vi" | "en") {
  return QUICK_TOPICS.flatMap((topic) => {
    const dir = path.join(ROOT, lang, topic);
    return fs
      .readdirSync(dir)
      .filter((file) => /^[^_].*\.md$/.test(file))
      .map((file) => {
        const { data } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
        return { topic, slug: file.slice(0, -3), access: String(data.access ?? "pro"), level: isLevel(data.level) ? data.level : ("mid" as const), order: Number(data.order ?? 9999), quiz: parseQuiz(data.quiz) };
      })
      .sort(compareQuestions);
  });
}

function realSet(lang: "vi" | "en"): QuickQuestion[] {
  const pool = content(lang).flatMap((item) => (item.access === "free" && item.quiz ? [{ ...item, quiz: item.quiz }] : []));
  return pickQuickSet(pool)!.map((item) => toQuickQuestion(item, item.quiz));
}

const candidate = (topic: string, level: QuickCandidate["level"], index: number): QuickCandidate => ({ slug: `${topic}-${level}-${index}`, topic, level });

describe("quick test selection", () => {
  it("Given the real content, Then 8 free questions, Junior before Mid, covering all seven areas, the same in vi and en", () => {
    const set = realSet("vi");
    const access = new Map(content("vi").map((item) => [item.slug, item.access]));
    expect(set).toHaveLength(QUICK_TOTAL);
    expect(new Set(set.map((item) => item.slug)).size).toBe(QUICK_TOTAL);
    expect(set.every((item) => access.get(item.slug) === "free")).toBe(true);
    expect(set.map((item) => item.level)).toEqual(["junior", "junior", "junior", "mid", "mid", "mid", "mid", "mid"]);
    expect(new Set(set.map((item) => item.area)).size).toBe(LEVEL_TEST_AREAS.length);
    expect(realSet("en").map((item) => item.slug)).toEqual(set.map((item) => item.slug));
  });

  it("Given the questions a visitor gets, Then every wrong option says why it is wrong, in vi and en", () => {
    for (const lang of ["vi", "en"] as const) {
      for (const { slug, quiz } of realSet(lang)) {
        const reasons = [0, 1, 2, 3].map((option) => wrongReason(quiz, option));
        expect(reasons.map(Boolean), `${lang}/${slug}`).toEqual([0, 1, 2, 3].map((option) => option !== quiz.answer));
        expect(new Set(reasons).size, `${lang}/${slug}`).toBe(4);
      }
    }
  });

  it("Given topics outside the seven areas, Then they are never asked", () => {
    const pool = [...[0, 1, 2, 3, 4].map((i) => candidate("jvm", "mid", i)), ...[0, 1, 2].map((i) => candidate("devops", "junior", i))];
    expect(pickQuickSet(pool)).toBeNull();
  });

  it("Given too few Mid questions (an owner made some Pro), Then no test rather than a borrowed question", () => {
    const juniors = Array.from({ length: 8 }, (_, i) => candidate("java-core", "junior", i));
    expect(pickQuickSet([...juniors, ...[0, 1, 2].map((i) => candidate("jvm", "mid", i))])).toBeNull();
    expect(pickQuickSet([...juniors, ...[0, 1, 2, 3].map((i) => candidate("jvm", "mid", i))])).toHaveLength(8);
  });
});

describe("quick test scoring", () => {
  const set = realSet("vi");
  // Đúng các câu ở vị trí đã cho, còn lại bỏ qua.
  const grade = (right: number[]) => gradeQuick(set, set.map((item, index) => (right.includes(index) ? item.quiz.answer : -1)));

  it("Given all correct, Then Middle with no weak area; Given none, Then Junior with no strong area", () => {
    expect(grade([0, 1, 2, 3, 4, 5, 6, 7])).toMatchObject({ level: "middle", score: 8, weak: null });
    expect(grade([])).toMatchObject({ level: "junior", score: 0, strong: null });
  });

  it("Given 5 correct, Then Middle needs at least 3 Mid ones", () => {
    expect(grade([0, 1, 2, 3, 4]).level).toBe("junior");
    expect(grade([0, 1, 3, 4, 5]).level).toBe("middle");
    expect(grade([3, 4, 5, 6]).level).toBe("junior");
  });

  it("Given the strongest and weakest area, Then one is an area with a right answer and the other one with a miss", () => {
    const result = grade([0, 3]);
    expect(result.strong).toBe(set[3].area);
    expect(result.weak).not.toBe(result.strong);
  });

  it("Given every possible outcome, Then its share link parses back to the same result", () => {
    for (let mask = 0; mask < 2 ** QUICK_TOTAL; mask++) {
      const result = grade(set.flatMap((_, index) => (mask & (1 << index) ? [index] : [])));
      expect(parseQuickResult(formatQuickResult(result)), `mask ${mask}`).toEqual(result);
    }
  });
});

describe("quick test share link", () => {
  it("Given a valid value, Then it parses, and the path holds nothing else", () => {
    expect(parseQuickResult("middle-6-system-design-jvm")).toEqual({ level: "middle", score: 6, strong: "system-design", weak: "jvm" });
    expect(quickResultPath("en", { level: "junior", score: 2, strong: "java", weak: "jvm" })).toBe("/en/share/level/junior-2-java-jvm/");
  });

  it.each([
    ["unknown level", "expert-6-java-jvm"],
    ["Senior, which this test cannot give", "senior-8-java-none"],
    ["score above 8", "middle-9-java-jvm"],
    ["two-digit or negative score", "middle-60-java-jvm"],
    ["negative score", "junior--1-java-jvm"],
    ["unknown area", "middle-6-kotlin-jvm"],
    ["Middle with a Junior score", "middle-4-java-jvm"],
    ["Junior with a Middle score", "junior-7-java-jvm"],
    ["perfect score with a weak area", "middle-8-java-jvm"],
    ["missing weak area", "middle-6-java-none"],
    ["strong area with zero correct", "junior-0-java-jvm"],
    ["same area twice", "middle-6-java-java"],
    ["extra text", "middle-6-java-jvm-hello"],
    ["markup", "middle-6-<b>java</b>-jvm"],
    ["trailing newline", "middle-6-java-jvm\n"],
    ["upper case", "MIDDLE-6-java-jvm"],
    ["empty", ""],
  ])("Given %s, Then rejected", (_, value) => {
    expect(parseQuickResult(value)).toBeNull();
  });
});

describe("saved answers", () => {
  const ids = ["a", "b"];
  it("Given answers of this set, Then restored; Given another set, junk or out-of-range picks, Then a fresh start", () => {
    expect(parseSavedPicks(JSON.stringify({ ids, picks: [2, -1] }), ids)).toEqual([2, -1]);
    for (const raw of [null, "{", "[]", JSON.stringify({ ids: ["x", "b"], picks: [1] }), JSON.stringify({ ids, picks: [4] }), JSON.stringify({ ids, picks: [1, 1, 1] })]) {
      expect(parseSavedPicks(raw, ids)).toEqual([]);
    }
  });
});
