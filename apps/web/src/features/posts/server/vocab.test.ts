import type { Root } from "mdast";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { describe, expect, it } from "vitest";
import { stripVocabMarkdown, stripVocabSections } from "./vocab";

// Markdown → cắt mục từ vựng → HTML, để xem phần còn lại thật sự render ra gì.
const strip = (markdown: string) =>
  String(
    unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(() => (tree: Root) => {
        stripVocabSections(tree);
      })
      .use(remarkRehype)
      .use(rehypeStringify)
      .processSync(markdown),
  ).trim();

const vi = ["## Câu hỏi phỏng vấn", "Hỏi.", "", "## Từ vựng tiếng Anh", "", "| Term | Nghĩa |", "| --- | --- |", "| heap | vùng nhớ |", "", "---", "", "Ghi chép dựa trên khoá học."].join("\n");

describe("stripVocabSections", () => {
  it("drops the Vietnamese vocabulary table and keeps the source line after ---", () => {
    const out = strip(vi);
    expect(out).toContain("Câu hỏi phỏng vấn");
    expect(out).not.toContain("Từ vựng");
    expect(out).not.toContain("heap");
    expect(out).toContain("Ghi chép dựa trên khoá học.");
  });

  it("drops the English phrases section up to the next H2", () => {
    const out = strip("## Useful phrases for interviews\n\n- say this\n\n## Remember\n\nKeep me.");
    expect(out).not.toContain("say this");
    expect(out).toContain("<h2>Remember</h2>");
    expect(out).toContain("Keep me.");
  });

  it("drops it when it is the last section", () => {
    expect(strip("Intro.\n\n## Useful phrases for interviews\n\n- a\n- b")).toBe("<p>Intro.</p>");
  });

  it("keeps a plain paragraph right after the table (Next up link, book note)", () => {
    const out = strip("## Từ vựng tiếng Anh\n\n| Term | Nghĩa |\n| --- | --- |\n| heap | vùng nhớ |\n\nTiếp theo: [bài 2](/posts/b2).");
    expect(out).not.toContain("heap");
    expect(out).toContain("Tiếp theo:");
  });

  it("leaves other headings and H3 sections with similar words alone", () => {
    const text = "## Từ vựng cơ bản của Java\n\nGiữ.\n\n### Từ vựng tiếng Anh\n\nGiữ luôn.";
    expect(strip(text)).toContain("Giữ luôn.");
    expect(strip(text)).toContain("Từ vựng cơ bản của Java");
  });
});

describe("stripVocabMarkdown", () => {
  it("removes the same lines from raw Markdown and ignores headings inside code fences", () => {
    const out = stripVocabMarkdown(["Intro", "```md", "## Từ vựng tiếng Anh", "```", "## Từ vựng tiếng Anh", "| a | b |", "---", "Nguồn"].join("\n"));
    expect(out).toBe(["Intro", "```md", "## Từ vựng tiếng Anh", "```", "---", "Nguồn"].join("\n"));
  });

  it("stops at the first plain paragraph after the list", () => {
    const out = stripVocabMarkdown(["## Useful phrases for interviews", "", "- \"say this\"", "  continued", "", "Next up: [part 2](/en/posts/b2)."].join("\n"));
    expect(out).toBe("Next up: [part 2](/en/posts/b2).");
  });
});
