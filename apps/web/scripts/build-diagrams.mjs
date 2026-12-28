// Vẽ sẵn mọi sơ đồ Mermaid trong nội dung thành SVG tĩnh, để trình duyệt không phải chạy Mermaid.
// Chạy: node scripts/build-diagrams.mjs            vẽ sơ đồ mới (khoá chưa có file), xoá file không còn dùng
//       node scripts/build-diagrams.mjs --force    vẽ lại tất cả
//       node scripts/build-diagrams.mjs --check    chỉ báo sơ đồ thiếu SVG (exit 1), không mở trình duyệt
// CI (job web của platform.yml) chạy bản thường trước test và next build; test diagrams-present báo sơ đồ thiếu.
//
// Vì sao vẽ sẵn: Mermaid đo chữ trong trình duyệt của người đọc. Trên vài trình duyệt (Brave chặn đo font), ô bị tính
// hẹp hơn chữ và nhãn tràn ra ngoài. Ở đây Mermaid chạy một lần trong Chromium không giao diện (Playwright), với đúng
// font Inter của site (gồm bộ chữ tiếng Việt), nhãn là <text> SVG thuần (htmlLabels: false, không foreignObject).
// Một trang, một lần nạp Mermaid cho mọi sơ đồ; sơ đồ đã có file (cùng khoá) thì bỏ qua.
//
// Ra: public/diagrams/<khoá>.svg, khoá = diagramKey(mã nguồn) (src/features/posts/diagram-key.ts).
// Mỗi SVG: không width/height cố định (chỉ viewBox; độ rộng tự nhiên ở biến --dg-w để CSS giới hạn), role="img" + aria-label, mọi id có tiền tố riêng của sơ đồ
// (nhiều sơ đồ cùng một trang không đụng id), màu là biến CSS --dg-* (prose.css đổi theo nền sáng/tối).
// Sau khi vẽ, script đo từng nhãn: chữ không được rộng hơn hình chứa nó quá 2px; có lỗi thì in ra và exit 1.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { DIAGRAM_DIR, diagramKey } from "../src/features/posts/diagram-key.ts";
import { cleanSvg, renderDiagrams } from "./lib/render-diagrams.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIRS = ["posts", "interview", "learn"].map((dir) => join(ROOT, "../../src/content", dir));
const OUT = join(ROOT, DIAGRAM_DIR);
const args = new Set(process.argv.slice(2));
const isForce = args.has("--force");
const isCheck = args.has("--check");

// ---------- 1. Gom mã nguồn: mọi khối ```mermaid trong bài (vi + en) và bộ câu hỏi phỏng vấn ----------
// Đọc bằng cùng remark như markdown.ts, nên node.value trùng đúng chữ mà trang sẽ băm (kể cả khối trong ::::sheet).
function markdownFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) return markdownFiles(file);
    return /\.mdx?$/.test(name) ? [file] : [];
  });
}

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkDirective);
const diagrams = new Map(); // khoá → { source, files }
for (const file of CONTENT_DIRS.flatMap(markdownFiles)) {
  const { content } = matter(readFileSync(file, "utf8"));
  visit(parser.parse(content), "code", (node) => {
    if (node.lang !== "mermaid") return;
    const key = diagramKey(node.value);
    const entry = diagrams.get(key) ?? { source: node.value, files: new Set() };
    entry.files.add(file.slice(join(ROOT, "../..").length + 1));
    diagrams.set(key, entry);
  });
}

mkdirSync(OUT, { recursive: true });
const existing = new Set(readdirSync(OUT).filter((name) => name.endsWith(".svg")).map((name) => name.slice(0, -4)));
const todo = [...diagrams.keys()].filter((key) => isForce || !existing.has(key));
console.log(`diagrams: ${diagrams.size} unique, ${diagrams.size - todo.length} up to date, ${todo.length} to render`);

if (isCheck) {
  const missing = [...diagrams.keys()].filter((key) => !existing.has(key));
  for (const key of missing) console.error(`  missing ${key}.svg  (${[...diagrams.get(key).files].join(", ")})`);
  if (missing.length) console.error("run: node scripts/build-diagrams.mjs");
  process.exit(missing.length ? 1 : 0);
}

// ---------- 4. Chạy ----------
const started = Date.now();
const results = todo.length ? await renderDiagrams(todo.map((key) => ({ key, source: diagrams.get(key).source }))) : [];
let failed = 0;
let overflowing = 0;
let checkedLabels = 0;
for (const result of results) {
  const { key } = result;
  const { source, files } = diagrams.get(key);
  const where = [...files].join(", ");
  if (result.error) {
    failed++;
    console.error(`  ERROR ${key} (${where}): ${result.error.split("\n")[0]}`);
    continue;
  }
  checkedLabels += result.checked;
  if (result.overflow.length) {
    overflowing++;
    console.error(`  OVERFLOW ${key} (${where}):`);
    for (const item of result.overflow.slice(0, 5)) console.error(`    "${item.text}" text ${item.textWidth}px > shape ${item.shapeWidth}px (+${item.over}px)`);
  }
  writeFileSync(join(OUT, `${key}.svg`), cleanSvg(key, source, result.svg));
}
// File của sơ đồ đã bị sửa hay xoá khỏi bài.
let removed = 0;
for (const key of existing) {
  if (diagrams.has(key)) continue;
  rmSync(join(OUT, `${key}.svg`));
  removed++;
}
console.log(`diagrams: rendered ${results.length - failed}, failed ${failed}, labels checked ${checkedLabels}, overflowing ${overflowing}, removed ${removed} stale, ${((Date.now() - started) / 1000).toFixed(1)}s`);
if (failed || overflowing) process.exit(1);
