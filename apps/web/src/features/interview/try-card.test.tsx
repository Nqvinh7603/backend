import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TryCard } from "./try-card";

const question = { id: "kb-a", group: "database", groupTitle: "Database", level: "junior" as const, href: "/interview/sql-queries/a/", quiz: { question: "Câu `SELECT` nào?", options: ["một", "hai", "ba", "bốn"], answer: 2, why: "Vì index." } };

describe("TryCard", () => {
  it("given a fresh page, when served, then the question and four options are in the HTML but not which one is right", () => {
    const html = renderToStaticMarkup(<TryCard locale="vi" questions={[question]} />);
    for (const option of question.quiz.options) expect(html).toContain(option);
    expect(html).not.toContain("Vì index.");
    expect(html).not.toContain('data-state="right"');
  });
});
