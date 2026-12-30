// Kiểm tra phân loại và các khối có loại trong bài: npm run check:posts
// Build đã kiểm frontmatter theo schema; script này kiểm những thứ schema không thấy được.
import { readdir, readFile } from "node:fs/promises";
import { keyLineProblems } from "./key-line.mjs";
import { CALLOUT_KINDS, LAYOUT_KINDS, extractCallouts } from "../src/lib/callouts.mjs";

const root = new URL("../src/content/posts/", import.meta.url);
const problems = [];
// Các mục không cần câu ý chính (docs/writing-voice.md, "Dáng một mục").
const NO_KEY_LINE = ["Bài tập", "5. Bài tập", "Exercises", "5. Exercises", "Từ vựng tiếng Anh", "English vocabulary", "Useful phrases for interviews", "Tóm tắt", "Summary", "Tham khảo", "References"];
const report = (file, message) => problems.push(`${file}: ${message}`);

function frontmatter(source) {
  const block = /^---\n([\s\S]*?)\n---/.exec(source)?.[1] ?? "";
  return Object.fromEntries(block.split("\n").map((line) => line.split(/:\s*/, 2)).filter(([key, value]) => key && value !== undefined));
}

const summaries = new Map();
for (const locale of ["vi", "en"]) {
  for (const name of await readdir(new URL(`${locale}/`, root))) {
    if (!name.endsWith(".md")) continue;
    const file = `${locale}/${name}`;
    const source = await readFile(new URL(file, root), "utf8");
    const data = frontmatter(source);
    if (data.draft === "true") continue;
    if (data.series && (!data.area || !data.level)) report(file, "bài trong series phải có area và level");

    for (const problem of keyLineProblems(source.replace(/^---\n[\s\S]*?\n---\n/, ""), NO_KEY_LINE)) report(file, problem);

    const lines = source.split("\n");
    // Bài tiếng Anh phải link sang bản /en/posts/, bài tiếng Việt sang /posts/; link nhầm vẫn mở được nên check:links không bắt.
    const wrongLocale = locale === "en" ? /\]\(\/posts\//g : /\]\(\/en\/posts\//g;
    if (wrongLocale.test(source)) report(file, `có link sang bài của ngôn ngữ kia (${locale === "en" ? "/posts/" : "/en/posts/"})`);
    const layout = Object.fromEntries(LAYOUT_KINDS.map((kind) => [kind, lines.filter((line) => new RegExp(`^:{3,4}${kind}\\b`).test(line)).length]));
    if (layout.summary > 1) report(file, "chỉ được một khối :::summary");
    if (lines.some((line) => /^:::deep\b/.test(line))) report(file, "khối deep phải mở bằng ::::deep[...] (bốn dấu hai chấm)");
    if (layout.sheet > 1) report(file, "chỉ được một khối ::::sheet");
    if (lines.some((line) => /^:::sheet\b/.test(line))) report(file, "khối sheet phải mở bằng ::::sheet (bốn dấu hai chấm)");
    if (layout.lab > 1) report(file, "chỉ được một khối ::::lab");
    if (lines.some((line) => /^:::lab\b/.test(line))) report(file, "khối lab phải mở bằng ::::lab (bốn dấu hai chấm)");
    if (layout.deep + layout.sheet + layout.lab !== lines.filter((line) => line.trim() === "::::").length) report(file, "số dòng ::::deep/::::sheet/::::lab không khớp số dòng :::: đóng");
    const opened = lines.filter((line) => /^:::[a-z]/.test(line) && !/^:::summary\b/.test(line));
    for (const line of lines) {
      if (/\S.*:::(tradeoff|pitfall|til|interview)\b/.test(line)) report(file, `khối phải mở ở đầu dòng: ${line.trim()}`);
    }
    for (const line of opened) {
      const kind = /^:::([a-z]+)/.exec(line)[1];
      if (!CALLOUT_KINDS.includes(kind)) report(file, `loại khối không hợp lệ: ${line}`);
      else if (!/^:::[a-z]+\[.+\]/.test(line)) report(file, `khối thiếu tiêu đề trong [...]: ${line}`);
    }
    const callouts = extractCallouts(source);
    if (callouts.length !== opened.length) report(file, `${opened.length} dòng mở khối nhưng chỉ đọc được ${callouts.length} khối (thiếu dòng ":::" đóng?)`);
    const ids = new Set();
    for (const callout of callouts) {
      if (ids.has(callout.id)) report(file, `trùng tiêu đề khối: ${callout.title}`);
      ids.add(callout.id);
      if (callout.kind === "interview" && !callout.level) report(file, `câu hỏi phỏng vấn thiếu level: ${callout.title}`);
      if (!callout.markdown) report(file, `khối rỗng: ${callout.title}`);
      if (/```mermaid/.test(callout.markdown)) report(file, `không đặt sơ đồ Mermaid trong khối: ${callout.title}`);
    }
    const counts = Object.fromEntries(CALLOUT_KINDS.map((kind) => [kind, callouts.filter((callout) => callout.kind === kind).length]));
    summaries.set(file, { ...counts, ...layout });
  }
}

// Bản vi và en của cùng một bài phải có cùng số khối mỗi loại.
for (const [file, counts] of summaries) {
  if (!file.startsWith("vi/")) continue;
  const translated = summaries.get(file.replace(/^vi\//, "en/"));
  if (!translated) continue;
  for (const kind of [...CALLOUT_KINDS, ...LAYOUT_KINDS]) {
    if (counts[kind] !== translated[kind]) report(file, `${kind}: vi có ${counts[kind]}, en có ${translated[kind]}`);
  }
}

const totals = Object.fromEntries(CALLOUT_KINDS.map((kind) => [kind, [...summaries.values()].reduce((sum, counts) => sum + counts[kind], 0)]));
console.log(`Khối có loại: ${CALLOUT_KINDS.map((kind) => `${kind} ${totals[kind]}`).join(", ")}`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Không có lỗi.");
