import { describe, expect, it } from "vitest";
import { compareQuestions, isLevel, splitSections } from "./parse";

describe("splitSections", () => {
  it("Given the three H2 sections, When split, Then short, details and tips come back in order regardless of heading language", () => {
    const vi = ["## Trả lời ngắn", "", "Ngắn.", "", "## Giải thích sâu", "", "Sâu.", "", "## Mẹo trả lời / Câu hỏi nối tiếp", "", "- Mẹo"].join("\n");
    const en = vi.replace("Trả lời ngắn", "Short answer").replace("Giải thích sâu", "Deep dive").replace("Mẹo trả lời / Câu hỏi nối tiếp", "Tips & follow-ups");
    expect(splitSections(vi)).toEqual({ short: "Ngắn.", details: "Sâu.", tips: "- Mẹo" });
    expect(splitSections(en)).toEqual(splitSections(vi));
  });

  it("Given a ## line inside a code fence, When split, Then it is not treated as a section", () => {
    const md = ["## A", "short", "## B", "```md", "## not a heading", "```", "## C", "tips"].join("\n");
    expect(splitSections(md).details).toBe("```md\n## not a heading\n```");
    expect(splitSections(md).tips).toBe("tips");
  });

  it("Given missing sections, When split, Then the missing parts are empty strings", () => {
    expect(splitSections("## Only\n\ntext")).toEqual({ short: "text", details: "", tips: "" });
    expect(splitSections("")).toEqual({ short: "", details: "", tips: "" });
  });
});

describe("splitSections (numbered quick-review format)", () => {
  const md = [
    "## Trả lời ngắn",
    "",
    "Ngắn **từ khoá**.",
    "",
    "## 1. A là gì?",
    "",
    "Một câu.",
    "",
    "```java",
    "## not a heading",
    "```",
    "",
    "## 2. So sánh",
    "",
    "| a | b |",
    "|---|---|",
    "| 1 | 2 |",
    "",
    "## Tóm tắt",
    "",
    "- Ý một",
    "",
    "## Câu hỏi nối tiếp",
    "",
    "- Hỏi? Đáp.",
    "",
    "::::deep[Bên trong]",
    "Chi tiết.",
    "::::",
  ].join("\n");

  it("Given numbered sections, When split, Then details keeps the ## headings of every middle section (Tóm tắt included)", () => {
    const { short, details } = splitSections(md);
    expect(short).toBe("Ngắn **từ khoá**.");
    expect(details.startsWith("## 1. A là gì?")).toBe(true);
    expect(details).toContain("## 2. So sánh");
    expect(details).toContain("## Tóm tắt\n\n- Ý một");
    expect(details).toContain("```java\n## not a heading\n```");
  });

  it("Given a ::::deep block after the follow-ups, When split, Then it moves to the end of details and tips keeps only the follow-ups", () => {
    const { details, tips } = splitSections(md);
    expect(tips).toBe("- Hỏi? Đáp.");
    expect(details.endsWith("::::deep[Bên trong]\nChi tiết.\n::::")).toBe(true);
    expect(details.indexOf("## Tóm tắt")).toBeLessThan(details.indexOf("::::deep"));
  });

  it("Given the English mirror, When split, Then the shape is the same", () => {
    const en = md.replace("Trả lời ngắn", "Short answer").replace("Tóm tắt", "Summary").replace("Câu hỏi nối tiếp", "Follow-up questions");
    const vi = splitSections(md);
    const out = splitSections(en);
    expect(out.tips).toBe(vi.tips);
    expect(out.details).toContain("## Summary");
  });

  it("Given numbered sections but no trailing unnumbered section, When split, Then everything after the short answer is details and tips is empty", () => {
    expect(splitSections("## S\n\nshort\n\n## 1. One\n\nx\n\n## 2. Two\n\ny")).toEqual({ short: "short", details: "## 1. One\n\nx\n\n## 2. Two\n\ny", tips: "" });
  });
});

describe("compareQuestions / isLevel", () => {
  it("orders by order, then level, then slug", () => {
    const items = [
      { order: 20, level: "junior" as const, slug: "b" },
      { order: 10, level: "senior" as const, slug: "z" },
      { order: 20, level: "junior" as const, slug: "a" },
      { order: 20, level: "mid" as const, slug: "0" },
    ];
    expect(items.sort(compareQuestions).map((item) => item.slug)).toEqual(["z", "a", "b", "0"]);
  });

  it("accepts only the three levels", () => {
    expect(["junior", "mid", "senior", "middle", undefined].map(isLevel)).toEqual([true, true, true, false, false]);
  });
});
