import { createHash } from "node:crypto";

// Tách khối code của bài học. Cùng luật với scripts/learn/lesson.mjs (script chạy thật mọi khối); content.test.ts đối chiếu khoá trace
// của mọi bài với file trong src/content/learn/traces.
export type CodeBlock = { lang: string; mode: "run" | "trace" | "fails" | null; stdin: string; code: string; meta: string };

const FENCE = /^```([\w-]*)([^\n]*)\n([\s\S]*?)^```$/gm;

const toBlock = (lang: string, rawMeta: string, code: string): CodeBlock => {
  const meta = rawMeta.trim();
  return { lang, meta, code, mode: (/^(run|trace|fails)\b/.exec(meta)?.[1] ?? null) as CodeBlock["mode"], stdin: (/stdin="([^"]*)"/.exec(meta)?.[1] ?? "").replaceAll("\\n", "\n") };
};

export const traceKey = (block: Pick<CodeBlock, "stdin" | "code">) => createHash("sha256").update(`${block.stdin}\n${block.code.trimEnd()}`).digest("hex").slice(0, 12);

export const blocksOf = (body: string): CodeBlock[] => [...body.matchAll(FENCE)].map((match) => toBlock(match[1], match[2], match[3]));

// `file="…"` thành tên trên khối code, để người học biết dán vào đâu. Đoạn com/example/expenses giống nhau ở mọi file nên rút lại.
const fileTitle = (meta: string) => /(?:^|\s)file="([^"]+)"/.exec(meta)?.[1].replace("/com/example/expenses/", "/…/") ?? "";

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const TRACE_MARK = (key: string) => `<div data-lesson-part="trace:${key}"></div>`;
export const PRACTICE_MARK = '<div data-lesson-part="practice"></div>';
const MARK = /<div data-lesson-part="([^"]+)"><\/div>/g;

// Markdown của bài → markdown cho renderMarkdown: khối `output` thành khung kết quả dính liền dưới khối code, khối `trace` và chỗ
// đặt bài tập (cuối mục "Tự làm") thành dấu mốc để trang thay bằng component.
export function prepareLesson(body: string, labels: { result: string; error: string; input: string; practiceHeading: string }, hasPractice: boolean) {
  const traces = new Map<string, CodeBlock>();
  const seen: CodeBlock[] = [];
  let text = body.replace(FENCE, (source: string, lang: string, meta: string, code: string) => {
    const block = toBlock(lang, meta, code);
    const before = seen.at(-1);
    seen.push(block);
    if (lang === "output") {
      const isError = before?.mode === "fails";
      if (before?.mode === "trace") return "";
      const input = before?.stdin ? `<p class="lesson-out-label">${labels.input}</p><pre>${escapeHtml(before.stdin).replaceAll("\n", "&#10;")}</pre>` : "";
      return `<div class="lesson-out"${isError ? ' data-error=""' : ""}>${input}<p class="lesson-out-label">${isError ? labels.error : labels.result}</p><pre>${escapeHtml(code.trimEnd()).replaceAll("\n", "&#10;")}</pre></div>`;
    }
    if (block.mode === "trace") {
      const key = traceKey(block);
      traces.set(key, block);
      return TRACE_MARK(key);
    }
    const file = fileTitle(block.meta);
    return block.mode || file ? `\`\`\`${lang}${file ? ` title="${file}"` : ""}\n${code}\`\`\`` : source;
  });
  if (hasPractice) {
    const start = text.indexOf(`\n## ${labels.practiceHeading}\n`);
    const end = start === -1 ? -1 : text.indexOf("\n## ", start + 4);
    const at = start === -1 || end === -1 ? text.length : end;
    text = `${text.slice(0, at).trimEnd()}\n\n${PRACTICE_MARK}\n${text.slice(at)}`;
  }
  return { text, traces };
}

// HTML đã dựng → các đoạn xen kẽ dấu mốc.
export function splitAtMarks(html: string): (string | { mark: string })[] {
  const parts: (string | { mark: string })[] = [];
  let last = 0;
  for (const match of html.matchAll(MARK)) {
    const before = html.slice(last, match.index).trim();
    if (before) parts.push(before);
    parts.push({ mark: match[1] });
    last = match.index + match[0].length;
  }
  const rest = html.slice(last).trim();
  if (rest) parts.push(rest);
  return parts;
}

// HTML của một khối code (rehype-pretty-code) → từng dòng, để khung "Chạy từng dòng" tô dòng đang chạy.
export function codeLines(html: string): string[] {
  const code = /<code[^>]*>([\s\S]*?)<\/code>/.exec(html)?.[1] ?? "";
  return code.split("\n").map((line) => line.replace(/^<span data-line="">([\s\S]*)<\/span>$/, "$1"));
}
