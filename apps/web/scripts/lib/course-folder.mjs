// Đọc một thư mục khoá học trên máy (không nằm trong repo này: repo công khai) thành các chương để gửi lên API.
//   <thư mục>/course/chNN-<tên>/bai-hoc.md     bài học, frontmatter: chapter, title, time, summary (tuỳ chọn)
//                              /phong-van.md   câu phỏng vấn (tuỳ chọn)
//                              /review.md      bài review code (tuỳ chọn), đáp án trong <details>
//   <thư mục>/dist/*-chNN-start.zip, *-chNN-solution.zip
// Phần thuần chữ (toChapter) tách riêng để test; không có chữ nào của khoá học ở đây.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import matter from "gray-matter";

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

// Sửa từng dòng ngoài khối code; dòng trong khối code giữ nguyên.
export function mapProse(markdown, change) {
  let fence = null;
  return markdown
    .split("\n")
    .map((line) => {
      const mark = FENCE.exec(line)?.[1];
      if (fence) {
        if (mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = null;
        return line;
      }
      if (mark) {
        fence = mark;
        return line;
      }
      return change(line);
    })
    .join("\n");
}

// Trang đọc tắt HTML thô, nên khối <details> thành khối gập ::::deep[…] của trình dựng Markdown.
export function detailsToDirective(markdown) {
  return mapProse(markdown, (line) => {
    if (/^\s*<details>\s*$/.test(line)) return "\u0000open";
    if (/^\s*<\/details>\s*$/.test(line)) return "\n::::";
    const summary = /^\s*<summary>(.*)<\/summary>\s*$/.exec(line);
    return summary ? `\u0000title${summary[1].trim()}` : line;
  })
    .replace(/\u0000open\s*\n\u0000title([^\n]*)/g, "::::deep[$1]\n")
    .replace(/\u0000open/g, "::::deep[]\n")
    .replace(/\u0000title/g, "");
}

// "# Chương 3. Tên" ở đầu file: bỏ ở bài học (trang đã có tên chương), thành mục "## Tên" ở hai file phụ, các mục con lùi một bậc.
export function dropTitle(markdown) {
  return markdown.replace(/^\s*# [^\n]*\n/, "").trim();
}

export function asSection(markdown) {
  const title = /^\s*# ([^\n]*)/.exec(markdown)?.[1].replace(/^Chương \d+\.\s*/, "").trim();
  const body = mapProse(dropTitle(markdown), (line) => (/^#{2,5} /.test(line) ? `#${line}` : line));
  return title ? `## ${title}\n\n${body}` : body;
}

const plain = (text) => text.replace(/[*_`]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();

export function firstParagraph(markdown) {
  const block = dropTitle(markdown).split(/\n\s*\n/)[0] ?? "";
  return FENCE.test(block) || /^[#>|-]/.test(block) ? "" : plain(block);
}

// summary hiện công khai ở mục lục. Chương trả phí không có summary trong frontmatter thì để trống, trừ khi người chạy chọn
// leads (lấy câu mở đầu bài làm mô tả).
export function toChapter({ lesson, interview, review }, { leads = false } = {}) {
  const { data, content } = matter(lesson);
  const number = Number(data.chapter);
  if (!Number.isInteger(number) || !data.title) throw new Error("bai-hoc.md needs chapter and title in its frontmatter");
  const free = number === 1;
  const summary = plain(String(data.summary ?? (free || leads ? firstParagraph(content) : "")));
  const body = [dropTitle(content), interview && asSection(interview), review && asSection(review)].filter(Boolean).map(detailsToDirective).join("\n\n");
  return { number, title: String(data.title), summary, duration: String(data.time ?? ""), free, body };
}

export function readCourse(folder, options) {
  const root = join(folder, "course");
  if (!existsSync(root)) throw new Error(`No course folder in ${folder}`);
  const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);
  const chapters = readdirSync(root)
    .filter((name) => /^ch\d\d-/.test(name) && existsSync(join(root, name, "bai-hoc.md")))
    .map((name) => {
      const dir = join(root, name);
      return toChapter({ lesson: read(join(dir, "bai-hoc.md")), interview: read(join(dir, "phong-van.md")), review: read(join(dir, "review.md")) }, options);
    })
    .sort((a, b) => a.number - b.number);
  const dist = join(folder, "dist");
  const files = (existsSync(dist) ? readdirSync(dist) : []).flatMap((name) => {
    const match = /^[a-z0-9][a-z0-9._-]*-ch(\d\d)-(start|solution)\.zip$/.exec(name);
    if (!match) return [];
    const bytes = readFileSync(join(dist, name));
    return [{ chapter: Number(match[1]), kind: match[2] === "start" ? "starter" : "solution", name, bytes, sha256: createHash("sha256").update(bytes).digest("hex") }];
  });
  return { chapters, files };
}
