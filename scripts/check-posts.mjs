// Kiểm tra phân loại và các khối có loại trong bài: npm run check:posts
// Build đã kiểm frontmatter theo schema; script này kiểm những thứ schema không thấy được.
import { readdir, readFile } from "node:fs/promises";
import { CALLOUT_KINDS, extractCallouts } from "../src/lib/callouts.mjs";

const root = new URL("../src/content/posts/", import.meta.url);
const problems = [];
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

    const lines = source.split("\n");
    const opened = lines.filter((line) => /^:::[a-z]/.test(line));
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
    summaries.set(file, counts);
  }
}

// Bản vi và en của cùng một bài phải có cùng số khối mỗi loại.
for (const [file, counts] of summaries) {
  if (!file.startsWith("vi/")) continue;
  const translated = summaries.get(file.replace(/^vi\//, "en/"));
  if (!translated) continue;
  for (const kind of CALLOUT_KINDS) {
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
