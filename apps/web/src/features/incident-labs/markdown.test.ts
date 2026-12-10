import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseMarkdown } from "./markdown";

const LABS = path.resolve(__dirname, "../../../../api/src/main/resources/incident-labs");

describe("postmortem markdown", () => {
  it("Given headings, paragraphs, lists, a table and a fenced block, When parsed, Then each becomes its own block", () => {
    const blocks = parseMarkdown(
      ["## Summary", "", "First line", "continues here with `code` and **bold**.", "", "### Detail", "- one", "- two *em*", "  wrapped", "", "1. first", "2. second", "", "| Time | Event |", "| --- | --- |", "| 12:00 | `start` |", "", "```java", "int x = 1;", "", "return x;", "```", "Tail"].join("\n"),
    );
    expect(blocks.map((block) => block.kind)).toEqual(["h2", "p", "h3", "ul", "ol", "table", "code", "p"]);
    expect(blocks[1]).toEqual({ kind: "p", inlines: [{ kind: "text", value: "First line continues here with " }, { kind: "code", value: "code" }, { kind: "text", value: " and " }, { kind: "strong", value: "bold" }, { kind: "text", value: "." }] });
    expect(blocks[3]).toMatchObject({ kind: "ul", items: [[{ kind: "text", value: "one" }], [{ kind: "text", value: "two " }, { kind: "em", value: "em" }, { kind: "text", value: " wrapped" }]] });
    expect(blocks[5]).toMatchObject({ kind: "table", head: [[{ value: "Time" }], [{ value: "Event" }]], rows: [[[{ value: "12:00" }], [{ kind: "code", value: "start" }]]] });
    expect(blocks[6]).toEqual({ kind: "code", lang: "java", code: "int x = 1;\n\nreturn x;" });
  });

  it("Given an unclosed fence, When parsed, Then the rest of the text is code and nothing is lost", () => {
    expect(parseMarkdown("```\na\nb")).toEqual([{ kind: "code", lang: "", code: "a\nb" }]);
  });

  it("Given a paragraph followed directly by a list, When parsed, Then the list is not glued to the paragraph", () => {
    expect(parseMarkdown("Intro:\n- a\n- b").map((block) => block.kind)).toEqual(["p", "ul"]);
  });

  const postmortems = fs.existsSync(LABS)
    ? fs.readdirSync(LABS).flatMap((slug) => ["vi", "en"].map((locale) => path.join(LABS, slug, `postmortem.${locale}.md`)).filter((file) => fs.existsSync(file)))
    : [];

  it.each(postmortems)("Given the shipped postmortem %s, When parsed, Then it has sections, no stray markdown and every fence closes", (file) => {
    const text = fs.readFileSync(file, "utf8");
    const blocks = parseMarkdown(text);
    expect(blocks.filter((block) => block.kind === "h2").length).toBeGreaterThanOrEqual(3);
    expect((text.match(/^\s*```/gm) ?? []).length % 2, "unbalanced ``` fences").toBe(0);
    for (const block of blocks) {
      if (block.kind === "p") expect(block.inlines.map((inline) => inline.value).join(""), "paragraph starting with a heading or fence").not.toMatch(/^(#|```)/);
      if (block.kind === "table") for (const row of block.rows) expect(row.length, "table row width").toBe(block.head.length);
    }
  });
});
