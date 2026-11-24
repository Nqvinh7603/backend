import { describe, expect, it } from "vitest";
import { extractInterviews, questionId, questionSlug, splitAnswer, uniqueSlugs } from "./parse";

const post = [
  "## Một mục",
  ":::tradeoff[Không phải câu hỏi]",
  "Bỏ qua.",
  ":::",
  "",
  ":::interview[Abstract class có `constructor` không?]{level=junior}",
  "**Có, và không bắt buộc có method abstract.**",
  "",
  "Constructor chạy qua `super(...)`.",
  ":::",
  "",
  "```md",
  ":::interview[Trong khối code, không tính]",
  ":::",
  "```",
  "",
  ":::interview[Câu không có cấp độ]",
  "```java",
  ":::",
  "```",
  "Hết.",
  ":::",
].join("\n");

describe("extractInterviews", () => {
  it("only takes :::interview blocks, outside code fences, with level and body", () => {
    const questions = extractInterviews(post);
    expect(questions.map((question) => question.title)).toEqual(["Abstract class có constructor không?", "Câu không có cấp độ"]);
    expect(questions[0].level).toBe("junior");
    expect(questions[1].level).toBeUndefined();
    expect(questions[0].markdown).toBe("**Có, và không bắt buộc có method abstract.**\n\nConstructor chạy qua `super(...)`.");
  });

  it("keeps a ':::' inside a fenced block as part of the answer", () => {
    expect(extractInterviews(post)[1].markdown).toBe("```java\n:::\n```\nHết.");
  });

  it("keeps the legacy id (kind + slug of the plain title) so saved Leitner schedules still match", () => {
    expect(extractInterviews(post)[0].id).toBe("interview-abstract-class-co-constructor-khong");
    expect(questionId("Đồng bộ hoá là gì?")).toBe("interview-dong-bo-hoa-la-gi");
  });
});

describe("question slugs", () => {
  it("drops diacritics and punctuation", () => {
    expect(questionSlug("HashMap khác Hashtable thế nào?")).toBe("hashmap-khac-hashtable-the-nao");
  });

  it("cuts long titles at a word boundary", () => {
    const slug = questionSlug("Khi new Child() lần đầu, các khối static, khối instance và constructor chạy theo thứ tự nào trong JVM?", 40);
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith("-")).toBe(false);
    expect("khi-new-child-lan-dau-cac-khoi-static-khoi-instance".startsWith(slug)).toBe(true);
  });

  it("falls back to a placeholder for titles without letters", () => {
    expect(questionSlug("???")).toBe("cau-hoi");
  });

  it("makes slugs unique inside a set", () => {
    expect(uniqueSlugs(["A là gì?", "A là gì!", "B", "A là gì"])).toEqual(["a-la-gi", "a-la-gi-2", "b", "a-la-gi-3"]);
  });
});

describe("splitAnswer", () => {
  it("takes a fully bold first paragraph as the short answer", () => {
    expect(splitAnswer("**Ngắn gọn.**\n\nChi tiết dài.")).toEqual({ short: "Ngắn gọn.", details: "Chi tiết dài." });
  });

  it("works when the answer is only the bold line", () => {
    expect(splitAnswer("**Chỉ một câu.**")).toEqual({ short: "Chỉ một câu.", details: "" });
  });

  it("does not split when the first paragraph is only partly bold", () => {
    const text = "**Có** nhưng còn tuỳ.\n\nThêm.";
    expect(splitAnswer(text)).toEqual({ details: text });
  });
});
