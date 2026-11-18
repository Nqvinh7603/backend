// Đếm chữ của bài: toàn bộ (không tính frontmatter) và phần hiện sẵn (ngoài ::::deep, code, :::interview).
// node scripts/count-words.mjs src/content/posts/vi/<slug>.md [...]
import { readFileSync } from "node:fs";

const words = (text) => text.split(/\s+/).filter(Boolean).length;

for (const file of process.argv.slice(2)) {
  const body = readFileSync(file, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");
  const visible = [];
  let inCode = false, inDeep = false, inInterview = false;
  for (const line of body.split("\n")) {
    if (/^(```|~~~)/.test(line)) { inCode = !inCode; continue; }
    if (inCode) continue;
    if (/^::::deep/.test(line)) { inDeep = true; continue; }
    if (inDeep) { if (line.trim() === "::::") inDeep = false; continue; }
    if (/^:::interview/.test(line)) { inInterview = true; continue; }
    if (inInterview) { if (line.trim() === ":::") inInterview = false; continue; }
    visible.push(line);
  }
  console.log(`${file.split("/").slice(-2).join("/")}\ttổng ${words(body)}\thiện ${words(visible.join("\n"))}`);
}
