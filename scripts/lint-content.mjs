// Soát văn phong bài viết theo docs/content-style.md: node scripts/lint-content.mjs [--locale vi|en|all] [--top N] [--json] [file...]
// Không chặn build: in danh sách bài xếp theo điểm (tệ nhất trước) để biên tập theo thứ tự.
// "Từ" = một token cách nhau bởi khoảng trắng (tiếng Việt: một tiếng), nên ngưỡng cho tiếng Việt chặt hơn tiếng Anh.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/content/posts");
const LIMITS = { summaryMin: 3, summaryMax: 5, summaryWords: 25, sentenceWords: 35, paragraphSentences: 5, codeLines: 40, interviewLines: 4 };
const WEIGHTS = {
  missingSummary: 15, summaryCount: 4, summaryBulletLong: 1, longSentence: 1, longParagraph: 2, filler: 2,
  questionHeading: 2, longCode: 3, missingInterview: 15, sectionNoOpening: 3, interviewShape: 1,
};

// Mục bị pipeline bỏ khi render (từ vựng) và mục không cần câu mở đầu.
const STRIPPED_SECTION = /^##\s+(Từ vựng tiếng Anh|Useful phrases for interviews)\s*$/;
const NO_OPENING_SECTION = /^##\s+(?:\d+\.\s+)?(Bài tập|Exercises|Ghi nhớ|Remember|Tóm tắt|Summary|Câu hỏi phỏng vấn|Interview questions|Tham khảo|References|Đọc thêm|Further reading)(?=\s|$)/i;

const FILLER = {
  vi: [
    /trong bài (viết )?này,? (chúng ta|mình|ta) sẽ/i, /hãy cùng/i, /không chỉ\b[^.!?\n]{1,80}\bmà còn\b/i, /như (chúng ta|ta|mọi người) (đã )?biết/i,
    /như đã (nói|đề cập) (ở )?trên/i, /có thể nói (rằng)?/i, /điều thú vị là/i, /bạn có (bao giờ|biết)/i, /nói một cách đơn giản/i,
    /một cách hiệu quả/i, /đóng vai trò (vô cùng |cực kỳ |rất )?quan trọng/i, /vô cùng/i, /cực kỳ/i, /tuyệt vời/i, /mạnh mẽ/i,
    /hoàn hảo/i, /liền mạch/i, /đáng kinh ngạc/i, /tóm lại,/i, /cần lưu ý rằng/i, /chúng ta hãy/i, /đi sâu vào/i,
  ],
  en: [
    /in this (post|article),? (we|i) (will|'ll)/i, /\blet'?s (dive|explore|take a look)/i, /\bnot only\b[^.!?\n]{1,80}\bbut also\b/i,
    /as we (all )?know/i, /it(?:'s| is) (worth noting|important to note)/i, /\bbasically\b/i, /simply put/i, /in a nutshell/i,
    /\bdelve/i, /\bdive (deep )?into\b/i, /game[- ]changer/i, /\bseamless(ly)?\b/i, /\brobust\b/i, /\bpowerful\b/i, /\bcrucial\b/i,
    /\bin conclusion\b/i, /as we can see/i, /\bplays a (vital|crucial|key) role\b/i, /\belevate\b/i,
  ],
};

function plain(text) {
  return text
    .replace(/<!--.*?-->/g, " ")
    .replace(/`[^`]*`/g, "CODE")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "URL")
    .replace(/[*_]{1,3}/g, "")
    .replace(/<[^>]+>/g, " ")
    .trim();
}

const words = (text) => plain(text).split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;

function sentences(text) {
  const protectedText = plain(text).replace(/\b(e\.g|i\.e|vs|etc|v\.v|Mr|Dr|No)\./gi, (m) => m.replace(/\./g, "§"));
  return protectedText.split(/(?<=[.!?…])["”)]?\s+(?=["“(\[]?[\p{Lu}\p{N}])/u).map((s) => s.trim()).filter((s) => words(s) > 0);
}

// Tách bài thành các khối: heading, code, table, list item, paragraph, directive. Bỏ frontmatter và mục từ vựng.
function blocks(source) {
  // Giữ số dòng khớp file: thay frontmatter bằng dòng trống thay vì cắt bỏ.
  const lines = source.replace(/^---\n[\s\S]*?\n---\n/, (fm) => fm.replace(/[^\n]/g, "")).split("\n");
  const out = [];
  let fence = null;
  let para = null;
  let stripped = false;
  let container = []; // ngăn xếp directive đang mở
  const flush = () => { if (para) out.push(para); para = null; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fence) {
      if (line.trimStart().startsWith(fence.marker)) { out.push({ type: "code", lang: fence.lang, lines: fence.count, line: fence.line, ctx: [...container] }); fence = null; }
      else fence.count++;
      continue;
    }
    const fenceOpen = /^\s*(```+|~~~+)\s*([\w-]*)/.exec(line);
    if (fenceOpen) { flush(); fence = { marker: fenceOpen[1], lang: fenceOpen[2], count: 0, line: i + 1 }; continue; }
    if (/^##\s/.test(line)) { flush(); stripped = STRIPPED_SECTION.test(line.trim()); }
    if (stripped) continue;
    const ctx = [...container];
    if (/^#{1,6}\s/.test(line)) { flush(); out.push({ type: "heading", depth: /^#+/.exec(line)[0].length, text: line.replace(/^#+\s*/, "").trim(), line: i + 1, ctx }); continue; }
    const dir = /^(:{3,4})([a-z]+)?(.*)$/.exec(line.trim());
    if (dir && line.startsWith(":::")) {
      flush();
      if (dir[2]) { container.push(dir[2]); out.push({ type: "directive", name: dir[2], text: dir[3], line: i + 1, ctx }); }
      else container.pop();
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    if (/^\s*\|/.test(line)) { flush(); if (out.at(-1)?.type !== "table") out.push({ type: "table", line: i + 1, ctx }); continue; }
    if (/^\s*<!--/.test(line)) { flush(); continue; }
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) { flush(); para = { type: "item", text: item[3], line: i + 1, ctx }; continue; }
    const text = line.replace(/^\s*>\s?/, "");
    if (para) para.text += " " + text.trim();
    else para = { type: "para", text: text.trim(), line: i + 1, ctx };
  }
  flush();
  return out;
}

function lint(source, locale) {
  const issues = [];
  const add = (kind, line, detail) => issues.push({ kind, line, detail });
  const list = blocks(source);
  const inside = (b, name) => b.ctx.includes(name);

  // Nhớ nhanh
  const summaryStart = list.findIndex((b) => b.type === "directive" && b.name === "summary");
  if (summaryStart < 0) add("missingSummary", 1, "không có :::summary");
  else {
    const bullets = list.filter((b) => b.type === "item" && inside(b, "summary"));
    if (bullets.length < LIMITS.summaryMin || bullets.length > LIMITS.summaryMax) add("summaryCount", list[summaryStart].line, `${bullets.length} ý (cần ${LIMITS.summaryMin}–${LIMITS.summaryMax})`);
    for (const b of bullets) if (words(b.text) > LIMITS.summaryWords) add("summaryBulletLong", b.line, `${words(b.text)} từ: ${plain(b.text).slice(0, 60)}…`);
  }

  // Câu và đoạn
  const proseTypes = new Set(["para", "item"]);
  for (const b of list) {
    if (!proseTypes.has(b.type)) continue;
    if (/^\*\*[^*]+\*\* (series|cụm bài)/i.test(b.text) || /^Cụm bài \*\*/.test(b.text)) continue; // dòng điều hướng cụm bài
    const ss = sentences(b.text);
    for (const s of ss) if (words(s) > LIMITS.sentenceWords) add("longSentence", b.line, `${words(s)} từ: ${s.slice(0, 70)}…`);
    if (b.type === "para" && ss.length > LIMITS.paragraphSentences) add("longParagraph", b.line, `${ss.length} câu`);
    for (const re of FILLER[locale]) { const m = re.exec(b.text); if (m) add("filler", b.line, `"${m[0]}"`); }
    if ((b.text.match(/—/g) ?? []).length >= 2) add("filler", b.line, "chuỗi gạch ngang dài (—)");
  }

  // Heading
  for (const b of list) {
    if (b.type !== "heading") continue;
    // Khung v2: mục con đánh số ("2.1 Vì sao …?") được là câu hỏi thật.
    if (/\?\s*$/.test(b.text) && !(b.depth >= 3 && /^\d+\.\d+\.?\s/.test(b.text))) add("questionHeading", b.line, b.text);
    for (const re of FILLER[locale]) if (re.test(b.text)) add("filler", b.line, `heading: ${b.text}`);
  }

  // Code dài ngoài ::::deep (đào sâu gập sẵn thì được dài)
  for (const b of list) if (b.type === "code" && b.lang !== "mermaid" && !b.ctx.includes("deep") && b.lines > LIMITS.codeLines) add("longCode", b.line, `${b.lines} dòng${b.lang ? ` (${b.lang})` : ""}`);

  // Câu hỏi phỏng vấn
  const interviews = list.filter((b) => b.type === "directive" && b.name === "interview");
  if (!interviews.length) add("missingInterview", 1, "không có :::interview");
  for (const q of interviews) {
    const start = list.indexOf(q);
    const body = [];
    for (let i = start + 1; i < list.length && list[i].ctx.includes("interview"); i++) body.push(list[i]);
    const first = body[0];
    if (!first || first.type !== "para" || !/^\*\*[^*]+\*\*$/.test(first.text.trim().replace(/`[^`]*`/g, "CODE"))) add("interviewShape", q.line, "chưa mở bằng một câu trả lời in đậm");
    else if (sentences(first.text).length > 1) add("interviewShape", q.line, "câu trả lời in đậm dài hơn một câu");
    const rest = body.slice(1).filter((b) => proseTypes.has(b.type) || b.type === "code" || b.type === "table");
    const lines = rest.reduce((n, b) => n + (b.type === "para" ? sentences(b.text).length : 1), 0);
    if (lines > LIMITS.interviewLines) add("interviewShape", q.line, `${lines} dòng sau câu trả lời (tối đa ${LIMITS.interviewLines})`);
  }

  // Mục phải mở bằng một câu nêu ý chính (bỏ qua sheet/lab vì chỉ hiện ở trang tóm tắt).
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.type !== "heading" || b.depth !== 2 || b.ctx.length) continue;
    if (NO_OPENING_SECTION.test(`## ${b.text}`)) continue;
    const next = list[i + 1];
    if (!next || next.type !== "para") add("sectionNoOpening", b.line, b.text);
  }
  return issues;
}

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const json = args.includes("--json") && args.splice(args.indexOf("--json"), 1);
const top = Number(flag("--top") ?? 0);
const localeArg = flag("--locale") ?? "all";
let files = args;
if (!files.length) {
  for (const locale of localeArg === "all" ? ["vi", "en"] : [localeArg]) {
    for (const name of (await readdir(path.join(ROOT, locale))).sort()) if (name.endsWith(".md")) files.push(path.join(ROOT, locale, name));
  }
}

const results = [];
for (const file of files) {
  const source = await readFile(file, "utf8");
  if (/^draft:\s*true/m.test(source)) continue;
  const locale = file.includes(`${path.sep}en${path.sep}`) ? "en" : "vi";
  const issues = lint(source, locale);
  const counts = {};
  for (const issue of issues) counts[issue.kind] = (counts[issue.kind] ?? 0) + 1;
  const score = Object.entries(counts).reduce((sum, [kind, n]) => sum + WEIGHTS[kind] * n, 0);
  results.push({ file: path.relative(ROOT, file), score, counts, issues });
}
results.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
const shown = top ? results.slice(0, top) : results;
const total = results.reduce((sum, r) => sum + r.score, 0);
const kindTotals = {};
for (const r of results) for (const [k, n] of Object.entries(r.counts)) kindTotals[k] = (kindTotals[k] ?? 0) + n;

if (json) console.log(JSON.stringify({ total, kindTotals, results: shown }, null, 2));
else {
  const short = { missingSummary: "noSummary", summaryCount: "sumCount", summaryBulletLong: "sumLong", longSentence: "longSent", longParagraph: "longPara", filler: "filler", questionHeading: "qHead", longCode: "longCode", missingInterview: "noQA", sectionNoOpening: "noOpen", interviewShape: "qaShape" };
  shown.forEach((r, i) => {
    const detail = Object.entries(r.counts).map(([k, n]) => `${short[k]} ${n}`).join(", ");
    console.log(`${String(i + 1).padStart(3)}. ${String(r.score).padStart(4)}  ${r.file}  ${detail}`);
  });
  if (files.length <= 4) for (const r of shown) for (const issue of r.issues) console.log(`  ${r.file}:${issue.line} ${issue.kind} ${issue.detail}`);
  console.log(`\n${results.length} bài, tổng điểm ${total}. ${Object.entries(kindTotals).map(([k, n]) => `${k} ${n}`).join(", ")}`);
}
