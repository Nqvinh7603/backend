import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { asSection, detailsToDirective, readCourse, toChapter } from "./course-folder.mjs";

// Chữ ở đây là chữ giả: repo công khai, không có nội dung khoá học.
const lesson = (number, extra = "") => `---\nchapter: ${number}\ntitle: "Chương mẫu"\ntime: "1 giờ"\n${extra}---\n\n# Chương ${number}. Chương mẫu\n\nCâu **mở đầu** của \`bài\`.\n\n## 1. Mục\n\n\`\`\`bash\n# ghi chú\n\`\`\`\n`;

describe("toChapter", () => {
  it("Given a lesson with two side files, Then one body with sections and no page title", () => {
    const chapter = toChapter({ lesson: lesson(1), interview: "# Chương 1. Câu hỏi mẫu\n\n## Một\n\nÝ.", review: "# Chương 1. Đọc mẫu\n\nĐề." });
    expect(chapter).toMatchObject({ number: 1, title: "Chương mẫu", duration: "1 giờ", free: true, summary: "Câu mở đầu của bài." });
    expect(chapter.body).not.toContain("# Chương 1. Chương mẫu");
    expect(chapter.body).toContain("## Câu hỏi mẫu\n\n### Một");
    expect(chapter.body).toContain("## Đọc mẫu");
    expect(chapter.body).toContain("\n# ghi chú\n");
  });

  it("Given a paid chapter without a summary, Then nothing of its text becomes public unless asked", () => {
    expect(toChapter({ lesson: lesson(2) })).toMatchObject({ free: false, summary: "" });
    expect(toChapter({ lesson: lesson(2) }, { leads: true }).summary).toBe("Câu mở đầu của bài.");
    expect(toChapter({ lesson: lesson(2, 'summary: "Mô tả riêng"\n') }).summary).toBe("Mô tả riêng");
  });

  it("Given no chapter number, Then it stops", () => {
    expect(() => toChapter({ lesson: "# x" })).toThrow("frontmatter");
  });
});

describe("detailsToDirective", () => {
  it("Given a details block, Then a folded block; code stays as written", () => {
    const out = detailsToDirective("<details>\n<summary>Đáp án</summary>\n\nMột.\n\n```html\n<details>\n```\n\n</details>\n");
    expect(out).toContain("::::deep[Đáp án]\n");
    expect(out).toContain("```html\n<details>\n```");
    expect(out).toMatch(/\n::::\n$/);
    expect(out).not.toContain("\u0000");
  });

  it("Given headings in code, Then asSection leaves them", () => {
    expect(asSection("# Chương 2. A\n\n## B\n\n```sh\n## c\n```")).toBe("## A\n\n### B\n\n```sh\n## c\n```");
  });
});

describe("readCourse", () => {
  let dir;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("Given a folder, Then chapters in order and only well-named zips", () => {
    dir = mkdtempSync(join(tmpdir(), "course-"));
    for (const [name, number] of [["ch02-b", 2], ["ch01-a", 1]]) {
      mkdirSync(join(dir, "course", name), { recursive: true });
      writeFileSync(join(dir, "course", name, "bai-hoc.md"), lesson(number));
    }
    mkdirSync(join(dir, "dist"));
    for (const name of ["demo-ch01-start.zip", "demo-ch02-solution.zip", "other.zip", "demo-ch02-notes.txt"]) writeFileSync(join(dir, "dist", name), name);
    const { chapters, files } = readCourse(dir);
    expect(chapters.map((chapter) => chapter.number)).toEqual([1, 2]);
    expect(files.map(({ chapter, kind }) => `${chapter}:${kind}`).sort()).toEqual(["1:starter", "2:solution"]);
    expect(files[0].sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});
