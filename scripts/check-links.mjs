// Kiểm tra link nội bộ sau khi build: npm run check:links
// Mỗi href (của thẻ <a> và <link>) bắt đầu bằng "/" phải trỏ tới một trang có trong dist, và phần #anchor (nếu có) phải là id trên trang đó.
import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const dist = new URL("../dist/", import.meta.url).pathname;
const SKIP = /^\/(pagefind|_astro|rss\.xml|en\/rss\.xml|sitemap|favicon|manifest\.webmanifest|icons\/)/;

async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => (entry.isDirectory() ? htmlFiles(join(dir, entry.name)) : entry.name.endsWith(".html") ? [join(dir, entry.name)] : [])));
  return nested.flat();
}

function pageOf(path) {
  const clean = decodeURIComponent(path.split("?")[0]);
  return join(dist, clean.endsWith("/") ? `${clean}index.html` : clean.endsWith(".html") ? clean : `${clean}/index.html`);
}

const files = await htmlFiles(dist);
const pages = new Map();
const idsOf = async (file) => {
  if (!pages.has(file)) {
    const html = await readFile(file, "utf8").catch(() => null);
    pages.set(file, html === null ? null : new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])));
  }
  return pages.get(file);
};

// Site Astro cũ không dựng câu Pro / câu mới (web chính steelreed.com mới có). Link tới câu phỏng vấn có file nội dung thật thì coi là đúng.
const contentRoot = new URL("../src/content/interview/vi/", import.meta.url).pathname;
async function isInterviewQuestion(path) {
  const match = /^\/(?:en\/)?interview\/([^/]+)\/([^/]+)\/?$/.exec(decodeURIComponent(path.split("?")[0]));
  if (!match) return false;
  return access(join(contentRoot, match[1], `${match[2]}.md`)).then(() => true, () => false);
}

const problems = [];
for (const file of files) {
  const html = await readFile(file, "utf8");
  const from = file.slice(dist.length - 1);
  for (const [, href] of html.matchAll(/<(?:a|link)\s[^>]*?\bhref="(\/[^"]*)"/g)) {
    if (SKIP.test(href)) continue;
    const [path, hash] = href.replaceAll("&amp;", "&").split("#");
    const target = path ? pageOf(path) : file;
    const ids = await idsOf(target);
    if (ids === null && !(await isInterviewQuestion(path))) problems.push(`${from}: trang không tồn tại ${href}`);
    else if (hash && !ids.has(decodeURIComponent(hash))) problems.push(`${from}: không có mục #${decodeURIComponent(hash)} trên ${path || "chính trang này"}`);
  }
}

const unique = [...new Set(problems)];
console.log(`Đã kiểm ${files.length} trang.`);
if (unique.length) {
  console.error(unique.join("\n"));
  console.error(`${unique.length} link hỏng.`);
  process.exit(1);
}
console.log("Không có link hỏng.");
