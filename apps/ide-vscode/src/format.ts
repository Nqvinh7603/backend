// Pure presentation helpers (no `vscode` import): grouping the catalog, run summaries, the results page HTML and
// mapping compile diagnostics to 0-based editor lines. Strings go through `t` (vscode.l10n.t in the extension).
import type { Diagnostic, ExerciseSummary, GradedRun, GradedTest, RunResponse, Verdict } from "./api";

export type Translate = (message: string, ...args: (string | number)[]) => string;

// Same placeholder style as vscode.l10n.t ({0}, {1}…), used by tests and as a fallback.
export const identity: Translate = (message, ...args) => message.replace(/\{(\d+)\}/g, (_, i: string) => String(args[Number(i)] ?? ""));

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export function verdictLabel(verdict: Verdict, t: Translate) {
  switch (verdict) {
    case "PASSED":
      return t("Passed");
    case "WRONG_ANSWER":
      return t("Wrong answer");
    case "TIME_LIMIT":
      return t("Time limit exceeded");
    case "MEMORY_LIMIT":
      return t("Memory limit exceeded");
    case "OUTPUT_LIMIT":
      return t("Output too long");
    case "RUNTIME_ERROR":
      return t("Runtime error");
    case "NOT_RUN":
      return t("Not run");
  }
}

export type Summary = { kind: "accepted" | "passed" | "failed" | "compile_error" | "sandbox_error"; text: string };

export function summarize(run: RunResponse, t: Translate): Summary {
  const result = run.result;
  if (run.status === "FAILED" || !result) return { kind: "sandbox_error", text: t("The grader failed to run your code. Try again in a moment.") };
  if (!result.compiled) return { kind: "compile_error", text: t("Compilation failed") };
  if (run.mode === "SUBMIT" && result.accepted) return { kind: "accepted", text: t("Accepted: {0}/{1} tests passed", result.passed, result.total) };
  if (result.passed === result.total) return { kind: "passed", text: t("All {0} examples passed", result.total) };
  return { kind: "failed", text: t("{0}/{1} tests passed", result.passed, result.total) };
}

// API lines are 1-based; out-of-range or missing lines go to the first line rather than being dropped.
export function editorDiagnostics(result: GradedRun | null, lineCount: number): (Diagnostic & { line0: number })[] {
  if (!result) return [];
  return result.diagnostics.map((d) => ({ ...d, line0: Math.min(Math.max((d.line || 1) - 1, 0), Math.max(lineCount - 1, 0)) }));
}

export type TopicGroup = { topic: string; exercises: ExerciseSummary[]; solved: number };

export function groupByTopic(exercises: ExerciseSummary[]): TopicGroup[] {
  const groups = new Map<string, ExerciseSummary[]>();
  for (const exercise of exercises) {
    const key = exercise.topic || "other";
    groups.set(key, [...(groups.get(key) ?? []), exercise]);
  }
  return [...groups.entries()].map(([topic, list]) => ({ topic, exercises: list, solved: list.filter((e) => e.solved).length }));
}

function block(label: string, value: string | null) {
  if (value === null || value === undefined) return "";
  return `<div class="io"><div class="io-label">${escapeHtml(label)}</div><pre>${escapeHtml(value === "" ? " " : value)}</pre></div>`;
}

function testRow(test: GradedTest, t: Translate) {
  const ok = test.verdict === "PASSED";
  const name = test.hidden ? t("Hidden test {0}", test.index + 1) : t("Example {0}", test.index + 1);
  // Local runs do not measure memory (memoryKb 0): show the time only.
  const meta = test.memoryKb > 0 ? `${test.timeMs} ms · ${Math.round(test.memoryKb / 1024)} MB` : `${test.timeMs} ms`;
  const details = test.hidden
    ? ""
    : `<div class="io-grid">${block(t("Input"), test.input)}${block(t("Expected"), test.expected)}${block(t("Your output"), test.stdout)}${test.stderr ? block("stderr", test.stderr) : ""}</div>`;
  return `<details class="test ${ok ? "ok" : "bad"}"${ok || test.hidden ? "" : " open"}><summary><span class="dot"></span><span class="name">${escapeHtml(name)}</span><span class="verdict">${escapeHtml(verdictLabel(test.verdict, t))}</span><span class="meta">${escapeHtml(meta)}</span></summary>${details}</details>`;
}

// Body of the results panel (the extension wraps it in a page with a CSP and theme styles). `notes`: extra lines
// under the heading, e.g. "Ran on your machine · JDK 25 · not a submission" and the Java-version hint.
export function resultBody(run: RunResponse, title: string, t: Translate, notes: string[] = []) {
  const summary = summarize(run, t);
  const noteHtml = notes.map((note) => `<p class="note">${escapeHtml(note)}</p>`).join("");
  const heading = `<h1>${escapeHtml(title)}</h1><p class="mode">${escapeHtml(run.mode === "SUBMIT" ? t("Submission") : t("Run on examples"))}</p>${noteHtml}`;
  const banner = `<div class="banner ${summary.kind}">${escapeHtml(summary.text)}</div>`;
  const result = run.result;
  if (!result) return heading + banner;
  if (!result.compiled) {
    const lines = result.diagnostics.map((d) => `<li>${escapeHtml(t("Line {0}", d.line))}: ${escapeHtml(d.message)}</li>`).join("");
    return `${heading}${banner}${lines ? `<ul class="diagnostics">${lines}</ul>` : ""}${result.compileOutput ? `<pre class="compile">${escapeHtml(result.compileOutput)}</pre>` : ""}`;
  }
  return `${heading}${banner}<div class="tests">${result.tests.map((test) => testRow(test, t)).join("")}</div>`;
}
