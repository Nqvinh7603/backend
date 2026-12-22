// HTML for the two webview panels (task and results). No scripts at all: the CSP allows only a nonce'd style
// block and https/data images. Colours come from VS Code theme variables, so light, dark and high contrast all work.
import MarkdownIt from "markdown-it";
import type { Exercise } from "./api";
import { escapeHtml, type Translate } from "./format";

// html: false — the statement's raw HTML is shown as text, never injected.
const markdown = new MarkdownIt({ html: false, linkify: true, typographer: false });

export function renderMarkdown(source: string) {
  return markdown.render(source);
}

const STYLE = `
:root { color-scheme: light dark; }
body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); padding: 8px 20px 32px; line-height: 1.55; max-width: 860px; }
h1 { font-size: 1.45em; margin: 12px 0 4px; }
h2 { font-size: 1.1em; margin: 22px 0 8px; }
p, li { margin: 6px 0; }
a { color: var(--vscode-textLink-foreground); }
code, pre { font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); }
code { background: var(--vscode-textCodeBlock-background); padding: 1px 4px; border-radius: 3px; }
pre { background: var(--vscode-textCodeBlock-background); padding: 8px 10px; border-radius: 4px; overflow-x: auto; white-space: pre-wrap; margin: 0; }
pre code { background: none; padding: 0; }
.meta-row { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 14px; color: var(--vscode-descriptionForeground); }
.chip { border: 1px solid var(--vscode-panel-border); border-radius: 10px; padding: 0 8px; font-size: 0.9em; }
.chip.pro { border-color: var(--vscode-charts-yellow); color: var(--vscode-charts-yellow); }
.chip.solved { border-color: var(--vscode-testing-iconPassed); color: var(--vscode-testing-iconPassed); }
.examples { display: grid; gap: 10px; }
.io-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; margin-top: 8px; }
.io-label { font-size: 0.85em; color: var(--vscode-descriptionForeground); margin-bottom: 2px; }
.keys { color: var(--vscode-descriptionForeground); margin-top: 24px; font-size: 0.9em; }
kbd { border: 1px solid var(--vscode-panel-border); border-bottom-width: 2px; border-radius: 3px; padding: 0 4px; font-family: inherit; }
.mode { color: var(--vscode-descriptionForeground); margin: 0 0 10px; }
.note { margin: 0 0 8px; padding: 4px 8px; border-left: 3px solid var(--vscode-textLink-foreground); color: var(--vscode-descriptionForeground); }
.banner { padding: 8px 12px; border-radius: 4px; margin: 8px 0 14px; font-weight: 600; border-left: 4px solid; }
.banner.accepted, .banner.passed { border-color: var(--vscode-testing-iconPassed); background: color-mix(in srgb, var(--vscode-testing-iconPassed) 12%, transparent); }
.banner.failed, .banner.compile_error, .banner.sandbox_error { border-color: var(--vscode-testing-iconFailed); background: color-mix(in srgb, var(--vscode-testing-iconFailed) 12%, transparent); }
.test { border: 1px solid var(--vscode-panel-border); border-radius: 4px; margin: 6px 0; padding: 6px 10px; }
.test summary { display: flex; align-items: center; gap: 10px; cursor: pointer; }
.test .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.test.ok .dot { background: var(--vscode-testing-iconPassed); }
.test.bad .dot { background: var(--vscode-testing-iconFailed); }
.test .name { font-weight: 600; }
.test .verdict { flex: 1; }
.test .meta { color: var(--vscode-descriptionForeground); font-size: 0.9em; }
.diagnostics { padding-left: 18px; }
.compile { margin-top: 10px; }
`;

export function page(cspSource: string, nonce: string, title: string, body: string) {
  const csp = `default-src 'none'; img-src ${cspSource} https: data:; style-src 'nonce-${nonce}';`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style nonce="${nonce}">${STYLE}</style></head><body>${body}</body></html>`;
}

export function statementBody(exercise: Exercise, t: Translate, isMac: boolean) {
  const chips = [
    `<span class="chip">${escapeHtml(exercise.difficulty)}</span>`,
    `<span class="chip">${escapeHtml(t("{0} min", exercise.minutes))}</span>`,
    exercise.access !== "free" ? `<span class="chip pro">Pro</span>` : "",
    exercise.solved ? `<span class="chip solved">${escapeHtml(t("Solved"))}</span>` : "",
    `<span class="chip">${escapeHtml(t("{0} hidden tests", exercise.hiddenTests))}</span>`,
    `<span class="chip">${escapeHtml(t("Time limit {0} ms · memory {1} MB", exercise.timeLimitMs, exercise.memoryMb))}</span>`,
  ].join("");
  const examples = exercise.examples
    .map(
      (example, index) =>
        `<div><div class="io-label">${escapeHtml(t("Example {0}", index + 1))}</div><div class="io-grid"><div><div class="io-label">${escapeHtml(t("Input"))}</div><pre>${escapeHtml(example.input || " ")}</pre></div><div><div class="io-label">${escapeHtml(t("Output"))}</div><pre>${escapeHtml(example.output || " ")}</pre></div></div></div>`,
    )
    .join("");
  const hints = exercise.hints.length
    ? `<h2>${escapeHtml(t("Hints"))}</h2>${exercise.hints.map((hint, index) => `<details><summary>${escapeHtml(t("Hint {0}", index + 1))}</summary>${renderMarkdown(hint)}</details>`).join("")}`
    : "";
  const mod = isMac ? "⌘" : "Ctrl";
  const keys = `<p class="keys">${escapeHtml(t("Run examples"))}: <kbd>${mod}</kbd>+<kbd>Enter</kbd> · ${escapeHtml(t("Submit"))}: <kbd>${mod}</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd></p>`;
  return `<h1>${escapeHtml(exercise.title)}</h1><div class="meta-row">${chips}</div>${renderMarkdown(exercise.statement)}${examples ? `<h2>${escapeHtml(t("Examples"))}</h2><div class="examples">${examples}</div>` : ""}${hints}${keys}`;
}
