// Gửi chương và zip của một khoá học từ một thư mục trên máy lên API (/api/admin/courses, cần quyền content.manage).
// Nội dung khoá học không bao giờ nằm trong repo này (repo công khai): script chỉ đọc thư mục được chỉ ra.
//
// Chạy trong apps/web:
//   node scripts/upload-course.mjs <thư mục> --dry-run                      đọc, vẽ sơ đồ, in danh sách; không gửi gì
//   STEELREED_SESSION=… node scripts/upload-course.mjs <thư mục> --origin https://steelreed.com [--publish]
// Tuỳ chọn:
//   --only 1,2      chỉ các chương này (cả zip của chúng)
//   --publish       đăng chương vừa gửi; không có thì chương mới là nháp, chương đã đăng vẫn giữ đăng
//   --leads         chương trả phí không có summary: lấy câu mở đầu bài làm mô tả công khai ở mục lục
//   --course <slug> mặc định ewallet
// STEELREED_SESSION: giá trị cookie SESSION của tài khoản quản trị. Chỉ nhận qua biến môi trường, không nhận qua tham số (tham số
// lộ trong ps và lịch sử shell), không in ra. Sơ đồ Mermaid được vẽ sẵn thành SVG ở đây (cần Chromium của Playwright).
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { diagramKey } from "../src/features/posts/diagram-key.ts";
import { readCourse } from "./lib/course-folder.mjs";
import { cleanSvg, renderDiagrams } from "./lib/render-diagrams.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { origin: { type: "string" }, course: { type: "string", default: "ewallet" }, only: { type: "string" }, publish: { type: "boolean", default: false }, leads: { type: "boolean", default: false }, "dry-run": { type: "boolean", default: false } },
});
const isDryRun = values["dry-run"];
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
if (positionals.length !== 1) fail("Usage: node scripts/upload-course.mjs <folder> --origin <url> [--publish] [--only 1,2] [--leads] [--dry-run]");

const session = process.env.STEELREED_SESSION;
let origin = null;
if (!isDryRun) {
  if (!values.origin) fail("--origin is required (for example https://steelreed.com)");
  const url = new URL(values.origin);
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) fail("--origin must be https (http only for localhost)");
  origin = url.origin;
  if (!session) fail("Set STEELREED_SESSION to the SESSION cookie of an admin account");
}

const only = values.only ? new Set(values.only.split(",").map(Number)) : null;
const wanted = (number) => !only || only.has(number);
const course = readCourse(resolve(positionals[0]), { leads: values.leads });
const chapters = course.chapters.filter((chapter) => wanted(chapter.number));
const files = course.files.filter((file) => wanted(file.chapter));
if (!chapters.length) fail("No chapter to upload");

// ---------- Sơ đồ ----------
const parser = unified().use(remarkParse).use(remarkGfm).use(remarkDirective);
const sources = new Map();
for (const chapter of chapters) {
  chapter.keys = new Set();
  visit(parser.parse(chapter.body), "code", (node) => {
    if (node.lang !== "mermaid") return;
    const key = diagramKey(node.value);
    chapter.keys.add(key);
    sources.set(key, node.value);
  });
}
const svgs = new Map();
if (sources.size) {
  for (const result of await renderDiagrams([...sources].map(([key, source]) => ({ key, source })))) {
    const where = chapters.filter((chapter) => chapter.keys.has(result.key)).map((chapter) => chapter.number).join(", ");
    if (result.error) fail(`Diagram in chapter ${where} does not render: ${result.error.split("\n")[0]}`);
    for (const item of result.overflow) console.warn(`  chapter ${where}: a diagram label is ${item.over}px wider than its shape`);
    svgs.set(result.key, cleanSvg(result.key, sources.get(result.key), result.svg));
  }
}

for (const chapter of chapters) {
  const zips = files.filter((file) => file.chapter === chapter.number).map((file) => file.kind);
  console.log(`  ${String(chapter.number).padStart(2)}  ${chapter.title}  (${chapter.free ? "free" : "paid"}, ${chapter.keys.size} diagrams, zips: ${zips.join(", ") || "none"})`);
  if (!chapter.summary) console.warn("      no summary: the public chapter list shows only the title (add summary: to the frontmatter, or use --leads)");
}
if (isDryRun) {
  console.log("Dry run: nothing was sent");
  process.exit(0);
}

// ---------- Gửi ----------
let csrf = null;
async function call(method, path, { body, type } = {}) {
  const response = await fetch(`${origin}${path}`, {
    method,
    body,
    redirect: "error",
    headers: { Accept: "application/json", Cookie: `SESSION=${session}${csrf ? `; XSRF-TOKEN=${csrf}` : ""}`, ...(type ? { "Content-Type": type } : {}), ...(csrf ? { "X-XSRF-TOKEN": decodeURIComponent(csrf) } : {}) },
  });
  for (const cookie of response.headers.getSetCookie()) csrf = /^XSRF-TOKEN=([^;]+)/.exec(cookie)?.[1] ?? csrf;
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    fail(`${method} ${path.split("?")[0]}: ${response.status} ${problem.detail ?? problem.error ?? ""}`);
  }
  return response;
}

const live = await (await call("GET", `/api/admin/courses/chapters?course=${encodeURIComponent(values.course)}`)).json();
const liveOf = (number) => live.find((chapter) => chapter.number === number);
if (!csrf) fail("The API sent no CSRF token");

for (const { keys, ...chapter } of chapters) {
  const published = values.publish || liveOf(chapter.number)?.published === true;
  const body = JSON.stringify({ course: values.course, ...chapter, published, diagrams: Object.fromEntries([...keys].map((key) => [key, svgs.get(key)])) });
  await call("PUT", "/api/admin/courses/chapters", { body, type: "application/json" });
  console.log(`chapter ${chapter.number}: sent (${published ? "published" : "draft"})`);
}
for (const file of files) {
  const known = liveOf(file.chapter)?.files.find((item) => item.kind === file.kind);
  if (known?.sha256 === file.sha256 && known.name === file.name) {
    console.log(`${file.name}: unchanged`);
    continue;
  }
  const query = new URLSearchParams({ course: values.course, chapter: String(file.chapter), kind: file.kind, name: file.name });
  await call("PUT", `/api/admin/courses/files?${query}`, { body: file.bytes, type: "application/zip" });
  console.log(`${file.name}: sent`);
}
