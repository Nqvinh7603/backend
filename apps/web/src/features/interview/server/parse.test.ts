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
