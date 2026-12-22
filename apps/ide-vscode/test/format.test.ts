import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isLocked, type Exercise, type ExerciseSummary, type RunResponse } from "../src/api";
import { editorDiagnostics, escapeHtml, groupByTopic, identity as t, resultBody, summarize } from "../src/format";
import { page, renderMarkdown, statementBody } from "../src/pages";
import { ensureStarter, hasCode, mainFile, resolveRoot, slugOf } from "../src/paths";

const run = (over: Partial<RunResponse> = {}, result: Partial<NonNullable<RunResponse["result"]>> = {}): RunResponse => ({
  id: "r",
  exercise: "sum",
  mode: "RUN",
  status: "DONE",
  queuePosition: 0,
  error: null,
  result: { compiled: true, diagnostics: [], compileOutput: null, tests: [], passed: 2, total: 2, accepted: false, ...result },
  ...over,
});

describe("summarize", () => {
  it("covers accepted, passed, failed, compile error and sandbox failure", () => {
    expect(summarize(run({ mode: "SUBMIT" }, { accepted: true, passed: 5, total: 5 }), t)).toEqual({ kind: "accepted", text: "Accepted: 5/5 tests passed" });
    expect(summarize(run(), t).kind).toBe("passed");
    expect(summarize(run({}, { passed: 1, total: 3 }), t)).toEqual({ kind: "failed", text: "1/3 tests passed" });
    expect(summarize(run({}, { compiled: false }), t).kind).toBe("compile_error");
    expect(summarize(run({ status: "FAILED", result: null }), t).kind).toBe("sandbox_error");
  });
});

describe("resultBody", () => {
  it("escapes user output and hides input/expected of hidden tests", () => {
    const html = resultBody(
      run({ mode: "SUBMIT" }, {
        passed: 1,
        total: 2,
        tests: [
          { index: 0, hidden: false, verdict: "WRONG_ANSWER", timeMs: 12, memoryKb: 20480, input: "1 2", expected: "3", stdout: "<script>x</script>", stderr: null },
          { index: 1, hidden: true, verdict: "PASSED", timeMs: 9, memoryKb: 10240, input: null, expected: null, stdout: null, stderr: null },
        ],
      }),
      "Tổng <b>",
      t,
    );
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("Tổng &lt;b&gt;");
    expect(html).toContain("Wrong answer");
    expect(html).toContain("Hidden test 2");
    expect(html.split("Hidden test 2")[1]).not.toContain("io-grid");
    expect(html).toContain(" open>");
  });

  it("lists compile diagnostics and output when compilation fails", () => {
    const html = resultBody(run({}, { compiled: false, diagnostics: [{ line: 3, severity: "ERROR", message: "';' expected" }], compileOutput: "Main.java:3: error" }), "x", t);
    expect(html).toContain("Line 3: &#39;;&#39; expected");
    expect(html).toContain("Main.java:3: error");
  });
});

describe("editorDiagnostics", () => {
  it("maps 1-based lines to 0-based and clamps out-of-range lines", () => {
    const result = run({}, { diagnostics: [{ line: 1, severity: "ERROR", message: "a" }, { line: 99, severity: "ERROR", message: "b" }, { line: 0, severity: "WARNING", message: "c" }] }).result;
    expect(editorDiagnostics(result, 10).map((d) => d.line0)).toEqual([0, 9, 0]);
    expect(editorDiagnostics(null, 10)).toEqual([]);
  });
});

describe("groupByTopic", () => {
  it("keeps API order inside each topic and counts solved", () => {
    const e = (slug: string, topic: string, solved = false) => ({ slug, topic, solved }) as ExerciseSummary;
    const groups = groupByTopic([e("a", "java", true), e("b", "sql"), e("c", "java"), e("d", "")]);
    expect(groups.map((g) => [g.topic, g.exercises.map((x) => x.slug), g.solved])).toEqual([
      ["java", ["a", "c"], 1],
      ["sql", ["b"], 0],
      ["other", ["d"], 0],
    ]);
  });
});

describe("pages", () => {
  it("renders markdown without raw HTML and wraps pages in a script-free CSP", () => {
    expect(renderMarkdown("**x** <img src=x onerror=alert(1)>")).toContain("&lt;img");
    const html = page("vscode-resource:", "n0nce", "T", "<p>x</p>");
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("style-src 'nonce-n0nce'");
    expect(html).not.toMatch(/script-src/);
  });

  it("statement shows meta, examples, hints and the platform shortcut", () => {
    const exercise = { title: "Tổng", difficulty: "easy", minutes: 10, access: "pro", solved: false, hiddenTests: 4, timeLimitMs: 2000, memoryMb: 256, statement: "Đọc `a b`", examples: [{ input: "1 2", output: "3" }], hints: ["Dùng `long`"] } as Exercise;
    const html = statementBody(exercise, t, true);
    expect(html).toContain("<code>a b</code>");
    expect(html).toContain("Pro");
    expect(html).toContain("4 hidden tests");
    expect(html).toContain("Hint 1");
    expect(html).toContain("⌘");
    expect(statementBody(exercise, t, false)).toContain("Ctrl");
  });

  it("escapeHtml covers quotes", () => {
    expect(escapeHtml(`"'<>&`)).toBe("&quot;&#39;&lt;&gt;&amp;");
  });
});

describe("paths", () => {
  it("resolves ~ and finds the slug only for <root>/<slug>/Main.java", () => {
    expect(resolveRoot("~/SteelReed", "/home/u")).toBe(path.join("/home/u", "SteelReed"));
    expect(resolveRoot("", "/home/u")).toBe(path.join("/home/u", "SteelReed"));
    const root = "/home/u/SteelReed";
    expect(slugOf(root, path.join(root, "sum-two", "Main.java"))).toBe("sum-two");
    expect(slugOf(root, path.join(root, "sum-two", "Other.java"))).toBeNull();
    expect(slugOf(root, path.join(root, "a", "b", "Main.java"))).toBeNull();
    expect(slugOf(root, "/elsewhere/sum/Main.java")).toBeNull();
    expect(() => mainFile(root, "../evil")).toThrow();
  });

  it("knows whether the member already wrote code", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "steelreed-"));
    expect(await hasCode(root, "sum")).toBe(false);
    await ensureStarter(root, "sum", "");
    expect(await hasCode(root, "sum")).toBe(false);
    await ensureStarter(root, "sum", "class Main {}");
    expect(await hasCode(root, "sum")).toBe(true);
    await fs.rm(root, { recursive: true, force: true });
  });

  it("locks only a Pro-only exercise sent without its text", () => {
    expect(isLocked({ access: "pro_only", canRun: false, starter: "" })).toBe(true);
    expect(isLocked({ access: "pro_only", canRun: true, starter: "class Main {}" })).toBe(false);
    expect(isLocked({ access: "pro", canRun: false, starter: "class Main {}" })).toBe(false);
    expect(isLocked({ access: "free", canRun: true, starter: "" })).toBe(false);
  });

  it("fills a blank file left by a locked exercise once the starter arrives", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "steelreed-"));
    await ensureStarter(root, "sum", "");
    const { file, created } = await ensureStarter(root, "sum", "class Main {}");
    expect(created).toBe(true);
    expect(await fs.readFile(file, "utf8")).toBe("class Main {}");
    await fs.rm(root, { recursive: true, force: true });
  });

  it("writes the starter once and never overwrites the user's code", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "steelreed-"));
    const first = await ensureStarter(root, "sum", "class Main {}");
    expect(first.created).toBe(true);
    await fs.writeFile(first.file, "// my work");
    const second = await ensureStarter(root, "sum", "class Main {}");
    expect(second.created).toBe(false);
    expect(await fs.readFile(first.file, "utf8")).toBe("// my work");
    await fs.rm(root, { recursive: true, force: true });
  });
});
