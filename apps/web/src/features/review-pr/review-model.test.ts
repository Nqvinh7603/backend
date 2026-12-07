import { describe, expect, it } from "vitest";
import { categoryForKey, isMarked, lineTargets, marksEndingAt, parseBlocks, selectRange, stepTarget, toSubmission } from "./review-model";
import { REVIEW_CATEGORIES, type Mark, type ReviewFile } from "./types";

const file = (path: string, lines: ReviewFile["lines"]): ReviewFile => ({ path, language: "java", added: false, additions: 1, deletions: 1, lineCount: 30, lines });
const files = [
  file("A.java", [
    { kind: "GAP", text: "", skipped: 4 },
    { kind: "CONTEXT", oldLine: 5, newLine: 5, text: "a" },
    { kind: "DEL", oldLine: 6, text: "old" },
    { kind: "ADD", newLine: 6, text: "new" },
  ]),
  file("B.java", [{ kind: "ADD", newLine: 1, text: "b" }]),
];

describe("review model", () => {
  it("only lines of the new version can be commented, in display order", () => {
    expect(lineTargets(files)).toEqual([
      { file: "A.java", line: 5 },
      { file: "A.java", line: 6 },
      { file: "B.java", line: 1 },
    ]);
  });

  it("j / k walk across files and stop at both ends", () => {
    const targets = lineTargets(files);
    expect(stepTarget(targets, null, 1)).toEqual({ file: "A.java", line: 5 });
    expect(stepTarget(targets, null, -1)).toEqual({ file: "B.java", line: 1 });
    expect(stepTarget(targets, { file: "A.java", line: 6 }, 1)).toEqual({ file: "B.java", line: 1 });
    expect(stepTarget(targets, { file: "B.java", line: 1 }, 1)).toEqual({ file: "B.java", line: 1 });
    expect(stepTarget(targets, { file: "A.java", line: 5 }, -1)).toEqual({ file: "A.java", line: 5 });
  });

  it("shift + click extends a range inside one file only", () => {
    expect(selectRange({ file: "A.java", line: 9 }, { file: "A.java", line: 5 }, true)).toEqual({ file: "A.java", from: 5, to: 9 });
    expect(selectRange({ file: "A.java", line: 9 }, { file: "B.java", line: 2 }, true)).toEqual({ file: "B.java", from: 2, to: 2 });
    expect(selectRange({ file: "A.java", line: 9 }, { file: "A.java", line: 5 }, false)).toEqual({ file: "A.java", from: 5, to: 5 });
  });

  it("a range never covers more than 5 lines, counted from the anchor", () => {
    expect(selectRange({ file: "A.java", line: 10 }, { file: "A.java", line: 40 }, true)).toEqual({ file: "A.java", from: 10, to: 14 });
    expect(selectRange({ file: "A.java", line: 10 }, { file: "A.java", line: 1 }, true)).toEqual({ file: "A.java", from: 6, to: 10 });
  });

  it("a comment shows under its last line and highlights its whole range", () => {
    const marks: Mark[] = [{ id: "1", file: "A.java", from: 3, to: 5, category: "BUG", note: "" }];
    expect(marksEndingAt(marks, "A.java", 5)).toHaveLength(1);
    expect(marksEndingAt(marks, "A.java", 3)).toHaveLength(0);
    expect(isMarked(marks, "A.java", 4)).toBe(true);
    expect(isMarked(marks, "B.java", 4)).toBe(false);
  });

  it("the submission drops ids and blank notes", () => {
    const marks: Mark[] = [
      { id: "1", file: "A.java", from: 3, to: 3, category: "SECURITY", note: "  " },
      { id: "2", file: "A.java", from: 7, to: 8, category: "BUG", note: " race " },
    ];
    expect(toSubmission(marks)).toEqual({
      marks: [
        { file: "A.java", from: 3, to: 3, category: "SECURITY", note: undefined },
        { file: "A.java", from: 7, to: 8, category: "BUG", note: "race" },
      ],
    });
  });

  it("keys 1-4 pick the category in screen order", () => {
    expect(categoryForKey("1", REVIEW_CATEGORIES)).toBe("BUG");
    expect(categoryForKey("4", REVIEW_CATEGORIES)).toBe("DESIGN");
    expect(categoryForKey("5", REVIEW_CATEGORIES)).toBeNull();
    expect(categoryForKey("j", REVIEW_CATEGORIES)).toBeNull();
  });

  it("PR text: a bold label followed by bullets becomes a paragraph and a list, with inline code", () => {
    const blocks = parseBlocks("Adds `GET /api/orders`.\n\n**Changes**\n- one `x`\n- two");
    expect(blocks).toEqual([
      { kind: "p", inline: [{ kind: "text", text: "Adds " }, { kind: "code", text: "GET /api/orders" }, { kind: "text", text: "." }] },
      { kind: "p", inline: [{ kind: "strong", text: "Changes" }] },
      { kind: "ul", items: [[{ kind: "text", text: "one " }, { kind: "code", text: "x" }], [{ kind: "text", text: "two" }]] },
    ]);
  });
});
