import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";

// Bài sự cố nằm trong jar của API (apps/api/src/main/resources/incident-labs/<slug>). API tự kiểm định dạng, hai ngôn ngữ
// và biên dịch code; ở đây kiểm phần chỉ web biết: câu phỏng vấn liên quan có thật (cả vi lẫn en) và tên câu ghi trong bài
// trùng tên câu hiện tại. Bài đang viết dở (chưa có lab.json) bị bỏ qua.
const ROOT = path.resolve(__dirname, "../../../../api/src/main/resources/incident-labs");
const INTERVIEW = path.resolve(__dirname, "../../../../../src/content/interview");

type Lab = { title: { vi: string; en: string }; related?: { ref: string; title: { vi: string; en: string } }[] };

const labs = fs.existsSync(ROOT)
  ? fs
      .readdirSync(ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(ROOT, entry.name, "lab.json")))
      .map((entry) => ({ slug: entry.name, data: JSON.parse(fs.readFileSync(path.join(ROOT, entry.name, "lab.json"), "utf8")) as Lab }))
  : [];

describe("Incident labs content", () => {
  it("ships at least the finished example lab", () => {
    expect(labs.map((lab) => lab.slug)).toContain("checkout-pool-exhaustion");
  });

  it.each(labs)("$slug: related interview questions exist in vi and en with the same title", ({ slug, data }) => {
    expect(data.related?.length ?? 0, `${slug} has related questions`).toBeGreaterThan(0);
    for (const related of data.related ?? []) {
      for (const locale of ["vi", "en"] as const) {
        const file = path.join(INTERVIEW, locale, `${related.ref}.md`);
        expect(fs.existsSync(file), `${related.ref} (${locale})`).toBe(true);
        expect(matter(fs.readFileSync(file, "utf8")).data.title, `${related.ref} (${locale}) title`).toBe(related.title[locale]);
      }
    }
  });
});
