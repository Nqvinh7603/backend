import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { reviewStrings } from "./strings";

// Bài Review PR nằm trong jar của API (apps/api/src/main/resources/review-pr). API tự kiểm định dạng, dòng đánh dấu, hai
// ngôn ngữ và biên dịch code (ReviewPrContentTest); ở đây kiểm phần chỉ web biết: câu phỏng vấn liên quan có thật
// (cả vi lẫn en), tên câu ghi trong bài trùng tên câu hiện tại, chủ đề có nhãn.
const ROOT = path.resolve(__dirname, "../../../../api/src/main/resources/review-pr");
const INTERVIEW = path.resolve(__dirname, "../../../../../src/content/interview");

type Exercise = { topic: string; issues: { id: string; related: { ref: string; title: { vi: string; en: string } }[] }[] };

const exercises = fs
  .readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({ slug: entry.name, data: JSON.parse(fs.readFileSync(path.join(ROOT, entry.name, "exercise.json"), "utf8")) as Exercise }));

describe("Review PR content", () => {
  it("ships thirty exercises", () => {
    expect(exercises).toHaveLength(30);
  });

  it.each(exercises)("$slug: both locales of the PR text, the senior review and every explanation exist", ({ slug, data }) => {
    for (const locale of ["vi", "en"]) {
      expect(fs.existsSync(path.join(ROOT, slug, `pr.${locale}.md`)), `pr.${locale}.md`).toBe(true);
      expect(fs.existsSync(path.join(ROOT, slug, `review.${locale}.md`)), `review.${locale}.md`).toBe(true);
      for (const issue of data.issues) {
        const file = path.join(ROOT, slug, "explain", `${issue.id}.${locale}.md`);
        expect(fs.readFileSync(file, "utf8").startsWith("# "), file).toBe(true);
      }
    }
  });

  it.each(exercises)("$slug: related interview questions exist in vi and en with the same title", ({ data }) => {
    for (const issue of data.issues) {
      expect(issue.related.length, issue.id).toBeGreaterThan(0);
      for (const related of issue.related) {
        for (const locale of ["vi", "en"] as const) {
          const file = path.join(INTERVIEW, locale, `${related.ref}.md`);
          expect(fs.existsSync(file), `${issue.id} → ${related.ref} (${locale})`).toBe(true);
          expect(matter(fs.readFileSync(file, "utf8")).data.title, `${related.ref} (${locale}) title`).toBe(related.title[locale]);
        }
      }
    }
  });

  it.each(exercises)("$slug: the topic has a label in both languages", ({ data }) => {
    expect(reviewStrings("vi").topics[data.topic]).toBeTruthy();
    expect(reviewStrings("en").topics[data.topic]).toBeTruthy();
  });
});
