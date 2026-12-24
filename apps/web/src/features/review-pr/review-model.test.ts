import { describe, expect, it } from "vitest";
import { categoryForKey, decisionFeedback, falseAlarm, fileSummary, fileTree, isMarked, issueElsewhere, issuesEndingAt, lineTargets, marksEndingAt, orderIssues, parseBlocks, selectRange, splitRows, stepFile, stepTarget, toSubmission } from "./review-model";
import { REVIEW_CATEGORIES, type GradedIssue, type GradedReview, type Mark, type ReviewFile } from "./types";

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

  it("given a decision and a summary, when submitted, then both go along, trimmed; a blank summary is dropped", () => {
    expect(toSubmission([], "REQUEST_CHANGES", "  Blocking: race.  ")).toEqual({ marks: [], decision: "REQUEST_CHANGES", summary: "Blocking: race." });
    expect(toSubmission([], "APPROVE", "   ")).toEqual({ marks: [], decision: "APPROVE" });
    expect(toSubmission([], "APPROVE", "x".repeat(2100)).summary).toHaveLength(2000);
  });

  it("keys 1-5 pick the category in screen order, Nit last", () => {
    expect(categoryForKey("1", REVIEW_CATEGORIES)).toBe("BUG");
    expect(categoryForKey("4", REVIEW_CATEGORIES)).toBe("DESIGN");
    expect(categoryForKey("5", REVIEW_CATEGORIES)).toBe("NIT");
    expect(categoryForKey("6", REVIEW_CATEGORIES)).toBeNull();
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

const issue = (id: string, over: Partial<GradedIssue>): GradedIssue => ({
  id,
  category: "BUG",
  categories: ["BUG"],
  severity: "MEDIUM",
  status: "FOUND",
  locations: [{ file: "A.java", from: 10, to: 11 }],
  title: { vi: id, en: id },
  explanation: { vi: "", en: "" },
  fixFile: "A.java",
  fix: "",
  related: [],
  ...over,
});

const graded = (over: Partial<GradedReview>): GradedReview => ({ score: 0, found: 0, partial: 0, missed: 0, falsePositives: 0, attempts: 1, best: 0, issues: [], marks: [], decisionPenalty: 0, seniorReview: { vi: "", en: "" }, ...over });

describe("split view", () => {
  it("given a change block, then the i-th deletion sits next to the i-th addition and the shorter side is blank", () => {
    const rows = splitRows([
      { kind: "GAP", text: "", skipped: 3 },
      { kind: "CONTEXT", oldLine: 4, newLine: 4, text: "a" },
      { kind: "DEL", oldLine: 5, text: "old1" },
      { kind: "DEL", oldLine: 6, text: "old2" },
      { kind: "ADD", newLine: 5, text: "new1" },
      { kind: "CONTEXT", oldLine: 7, newLine: 6, text: "b" },
      { kind: "ADD", newLine: 7, text: "only new" },
    ]);
    expect(rows.map((r) => (r.kind === "gap" ? `gap${r.skipped}` : `${r.left?.text ?? "-"}|${r.right?.text ?? "-"}`))).toEqual(["gap3", "a|a", "old1|new1", "old2|-", "b|b", "-|only new"]);
  });

  it("given a deletion after an addition, then it starts a new block instead of pairing backwards", () => {
    const rows = splitRows([
      { kind: "ADD", newLine: 1, text: "n" },
      { kind: "DEL", oldLine: 1, text: "o" },
    ]);
    expect(rows.map((r) => (r.kind === "pair" ? `${r.left?.text ?? "-"}|${r.right?.text ?? "-"}` : ""))).toEqual(["-|n", "o|-"]);
  });
});

describe("false alarms", () => {
  const at = (from: number, to = from, file = "A.java"): Mark => ({ id: `${file}:${from}`, file, from, to, category: "BUG", note: "" });
  const marks = [at(11), at(14, 15), at(20), at(12, 12, "B.java"), at(5)];
  const result = graded({
    issues: [issue("race", {}), issue("other-file", { locations: [{ file: "C.java", from: 12, to: 12 }] })],
    marks: [
      { index: 0, verdict: "HIT", issueId: "race" },
      { index: 1, verdict: "FALSE_POSITIVE" },
      { index: 2, verdict: "FALSE_POSITIVE" },
      { index: 3, verdict: "FALSE_POSITIVE", why: null },
      { index: 4, verdict: "FALSE_POSITIVE", why: { vi: "Khoá nằm ở database.", en: "The database holds the lock." } },
    ],
  });

  it("given a false alarm, then the exercise's reason comes first, else the real issue close by, else the general advice", () => {
    expect(marks.map((mark) => falseAlarm(result, marks, mark))).toEqual([
      null,
      { kind: "near", from: 10, to: 11 },
      { kind: "plain" },
      { kind: "plain" },
      { kind: "fine", why: { vi: "Khoá nằm ở database.", en: "The database holds the lock." } },
    ]);
  });

  it("given a review that is not graded yet, then nothing is said", () => {
    expect(falseAlarm(null, marks, marks[1])).toBeNull();
  });
});

describe("a finding on the caller", () => {
  const at = (file: string, from: number): Mark => ({ id: `${file}:${from}`, file, from, to: from, category: "BUG", note: "" });
  const marks = [at("Service.java", 40), at("Repo.java", 9), at("Service.java", 90)];
  const result = graded({
    issues: [issue("n-plus-one", { locations: [{ file: "Repo.java", from: 7, to: 7 }] })],
    marks: [
      { index: 0, verdict: "HIT", issueId: "n-plus-one" },
      { index: 1, verdict: "DUPLICATE", issueId: "n-plus-one" },
      { index: 2, verdict: "FALSE_POSITIVE" },
    ],
  });

  it("given a finding that counts for an issue explained in another place, then it leads there; next to it or a false alarm does not", () => {
    expect(marks.map((mark) => issueElsewhere(result, marks, mark)?.id ?? null)).toEqual(["n-plus-one", null, null]);
    expect(issueElsewhere(null, marks, marks[0])).toBeNull();
  });
});

describe("file tree", () => {
  it("given files under a shared root, then the root is hoisted and files are grouped by the rest of their directory", () => {
    const tree = fileTree(["src/main/java/com/example/order/OrderService.java", "src/main/java/com/example/order/web/OrderController.java", "src/main/resources/db/V3__idx.sql"]);
    expect(tree.root).toBe("src/main");
    expect(tree.groups).toEqual([
      { dir: "java/com/example/order", files: [{ path: "src/main/java/com/example/order/OrderService.java", name: "OrderService.java" }] },
      { dir: "java/com/example/order/web", files: [{ path: "src/main/java/com/example/order/web/OrderController.java", name: "OrderController.java" }] },
      { dir: "resources/db", files: [{ path: "src/main/resources/db/V3__idx.sql", name: "V3__idx.sql" }] },
    ]);
  });

  it("given one directory, then every file sits at the top level; files at the repo root work too", () => {
    expect(fileTree(["a/b/X.java", "a/b/Y.java"])).toEqual({ root: "a/b", groups: [{ dir: "", files: [{ path: "a/b/X.java", name: "X.java" }, { path: "a/b/Y.java", name: "Y.java" }] }] });
    expect(fileTree(["pom.xml", "src/A.java"]).root).toBe("");
  });

  it("] and [ go to the next and previous file and wrap around", () => {
    const paths = ["A", "B", "C"];
    expect(stepFile(paths, null, 1)).toBe("A");
    expect(stepFile(paths, "C", 1)).toBe("A");
    expect(stepFile(paths, "A", -1)).toBe("C");
    expect(stepFile([], "A", 1)).toBeNull();
  });

  it("counts my comments per file, and after grading the missed issues in it", () => {
    const marks: Mark[] = [{ id: "1", file: "A.java", from: 1, to: 1, category: "BUG", note: "" }];
    const result = graded({ issues: [issue("a", { status: "MISSED" }), issue("b", { status: "FOUND" }), issue("c", { locations: [{ file: "B.java", from: 1, to: 1 }] })] });
    expect(fileSummary("A.java", marks, null)).toEqual({ marks: 1, issues: 0, missed: 0 });
    expect(fileSummary("A.java", marks, result)).toEqual({ marks: 1, issues: 2, missed: 1 });
  });
});

describe("results", () => {
  it("puts the model comment under the last line of every location of an issue", () => {
    const result = graded({ issues: [issue("a", { locations: [{ file: "A.java", from: 10, to: 11 }, { file: "B.java", from: 3, to: 3 }] })] });
    expect(issuesEndingAt(result, "A.java", 11).map((i) => i.id)).toEqual(["a"]);
    expect(issuesEndingAt(result, "A.java", 10)).toEqual([]);
    expect(issuesEndingAt(result, "B.java", 3).map((i) => i.id)).toEqual(["a"]);
    expect(issuesEndingAt(null, "A.java", 11)).toEqual([]);
  });

  it("lists blockers first, and within a severity the missed ones first", () => {
    const ordered = orderIssues([issue("low", { severity: "LOW", status: "MISSED" }), issue("med-found", { status: "FOUND" }), issue("high", { severity: "HIGH", status: "FOUND" }), issue("med-missed", { status: "MISSED" })]);
    expect(ordered.map((i) => i.id)).toEqual(["high", "med-missed", "med-found", "low"]);
  });

  it("explains the decision: approving a blocker is called out, request changes on a blocker is right, no blocker means either", () => {
    expect(decisionFeedback(graded({ decision: "APPROVE", expectedDecision: "REQUEST_CHANGES", decisionPenalty: 15 }))).toBe("approved-blocker");
    expect(decisionFeedback(graded({ decision: "REQUEST_CHANGES", expectedDecision: "REQUEST_CHANGES" }))).toBe("right");
    expect(decisionFeedback(graded({ decision: "APPROVE", expectedDecision: null }))).toBe("either");
    expect(decisionFeedback(graded({ decision: null }))).toBe("none");
  });
});
