import { describe, expect, it } from "vitest";
import { buildTree, collapseDiff, draftToSave, elapsedSeconds, formatClock, hintPoints, lineDiff, nextHintCost, parseDraft, timePoints, verifyFiles, type TreeNode } from "./console-model";
import type { LabFile } from "./types";

const file = (path: string, editable = false, content = ""): LabFile => ({ path, editable, content });

describe("timer", () => {
  it("Given an active attempt, When the browser clock is off, Then the time comes from the server plus local ticks", () => {
    const attempt = { startedAt: "2026-12-09T10:00:00Z", now: "2026-12-09T10:05:00Z", finishedAt: null };
    expect(elapsedSeconds(attempt, 1_000_000, 1_000_000)).toBe(300);
    expect(elapsedSeconds(attempt, 1_000_000, 1_007_500)).toBe(307);
  });

  it("Given a finished attempt, When rendered later, Then the clock is frozen at the finish", () => {
    expect(elapsedSeconds({ startedAt: "2026-12-09T10:00:00Z", now: "2026-12-09T11:00:00Z", finishedAt: "2026-12-09T10:12:34Z" }, 0, 99_999)).toBe(754);
  });

  it("formats mm:ss and h:mm:ss", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(754)).toBe("12:34");
    expect(formatClock(3725)).toBe("1:02:05");
  });
});

describe("score preview (same rules as the API)", () => {
  it("Given the time to fix, Then 20 within the lab minutes, linear to 0 at three times", () => {
    expect(timePoints(20 * 60, 20)).toBe(20);
    expect(timePoints(40 * 60, 20)).toBe(10);
    expect(timePoints(60 * 60, 20)).toBe(0);
    expect(timePoints(90 * 60, 20)).toBe(0);
  });

  it("Given hints used, Then 10 minus 3 / 3 / 4", () => {
    expect([0, 1, 2, 3].map(hintPoints)).toEqual([10, 7, 4, 0]);
    expect([0, 1, 2, 3].map(nextHintCost)).toEqual([3, 3, 4, 0]);
  });
});

describe("file tree", () => {
  const files = [
    file("src/main/java/com/shop/checkout/CheckoutService.java", true),
    file("src/main/java/com/shop/checkout/CheckoutController.java"),
    file("src/main/java/com/shop/CheckoutApplication.java"),
    file("src/main/java/com/shop/infra/db/ConnectionPool.java"),
    file("src/main/java/com/shop/infra/payment/PaymentClient.java"),
  ];
  const names = (nodes: TreeNode[]): unknown[] => nodes.map((node) => (node.kind === "dir" ? { [node.name]: names(node.children) } : node.name));

  it("Given Java sources, When the tree is built, Then the shared folders are dropped, single-child folders merge, folders come first", () => {
    expect(names(buildTree(files))).toEqual([{ checkout: ["CheckoutController.java", "CheckoutService.java"] }, { infra: [{ db: ["ConnectionPool.java"] }, { payment: ["PaymentClient.java"] }] }, "CheckoutApplication.java"]);
    expect(names(buildTree([files[3], files[4], file("README.md")]))).toEqual([{ "src/main/java/com/shop/infra": [{ db: ["ConnectionPool.java"] }, { payment: ["PaymentClient.java"] }] }, "README.md"]);
  });

  it("keeps the full path on each file node and handles a single file", () => {
    const tree = buildTree([files[0]]);
    expect(tree).toEqual([{ kind: "file", name: "CheckoutService.java", path: files[0].path, file: files[0] }]);
  });
});

describe("drafts", () => {
  const files = [file("A.java", true, "a"), file("B.java", false, "b")];

  it("Given stored edits, When loaded, Then only editable files with string content are kept; junk is ignored", () => {
    expect(parseDraft(JSON.stringify({ "A.java": "a2", "B.java": "hack", "C.java": "x" }), files)).toEqual({ "A.java": "a2" });
    expect(parseDraft(JSON.stringify({ "A.java": 3 }), files)).toEqual({});
    expect(parseDraft("{not json", files)).toEqual({});
    expect(parseDraft(null, files)).toEqual({});
  });

  it("Given an edit reverted to the original, When saved, Then it leaves the draft", () => {
    expect(draftToSave({ "A.java": "a" }, files)).toEqual({});
    expect(draftToSave({ "A.java": "a3" }, files)).toEqual({ "A.java": "a3" });
  });

  it("Given a verification, Then every editable file is sent, edited or not, and read-only ones never", () => {
    expect(verifyFiles(files, {})).toEqual([{ path: "A.java", content: "a" }]);
    expect(verifyFiles(files, { "A.java": "a9" })).toEqual([{ path: "A.java", content: "a9" }]);
  });
});

describe("solution diff", () => {
  it("Given a changed line, When diffed, Then it is a delete plus an add with both line numbers", () => {
    expect(lineDiff("a\nb\nc", "a\nB\nc\nd")).toEqual([
      { kind: "same", text: "a", oldLine: 1, newLine: 1 },
      { kind: "add", text: "B", oldLine: null, newLine: 2 },
      { kind: "del", text: "b", oldLine: 2, newLine: null },
      { kind: "same", text: "c", oldLine: 3, newLine: 3 },
      { kind: "add", text: "d", oldLine: null, newLine: 4 },
    ]);
  });

  it("Given long unchanged stretches, When collapsed, Then only 3 lines of context remain around each change", () => {
    const before = Array.from({ length: 20 }, (_, i) => `l${i}`).join("\n");
    const after = before.replace("l10", "L10");
    const chunks = collapseDiff(lineDiff(before, after));
    expect(chunks.map((chunk) => (chunk.kind === "gap" ? chunk.count : chunk.rows.length))).toEqual([7, 8, 6]);
    expect(chunks[0].kind).toBe("gap");
  });
});
