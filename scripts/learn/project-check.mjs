#!/usr/bin/env node
/**
 * Bài chặng 4 và 5 in code của dự án thật (projects/expense-tracker), không chạy được bằng check.mjs.
 * Công cụ này dò từng dòng code trong bài: dòng nào không có trong dự án thì in ra để người viết xem lại
 * (code cố ý sai, hoặc dòng bị gõ khác đi).
 *
 *   node scripts/learn/project-check.mjs <slug> …
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { blocksOf, frontmatterOf } from "./lesson.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LESSONS = join(HERE, "../../src/content/learn");
const PROJECT = join(HERE, "../../projects/expense-tracker");
const LANGS = new Set(["java", "sql", "xml", "yaml", "yml", "properties", "dockerfile", "caddyfile", "http", "json", "text", "bash", "sh"]);
const squash = (line) => line.replace(/\s+/g, " ").trim();

const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "."], { cwd: PROJECT, encoding: "utf8" }).split("\n").filter(Boolean);
const known = new Set(files.flatMap((file) => {
  try { return readFileSync(join(PROJECT, file), "utf8").split("\n").map(squash); } catch { return []; }
}));

let missing = 0;
for (const slug of process.argv.slice(2)) {
  for (const locale of ["vi", "en"]) {
    const raw = readFileSync(join(LESSONS, locale, `${slug}.md`), "utf8");
    const { body } = frontmatterOf(raw);
    for (const block of blocksOf(body)) {
      if (block.mode || !LANGS.has(block.lang)) continue;
      const code = (block.code ?? block.text ?? "").split("\n").map(squash);
      const odd = code.filter((line) => line.length > 2 && line !== "..." && line !== "// ..." && !known.has(line));
      if (odd.length === 0) continue;
      missing += odd.length;
      console.log(`${locale}/${slug}:${block.line} (${block.lang})\n${odd.map((line) => `    ${line}`).join("\n")}`);
    }
  }
}
console.log(missing === 0 ? "Mọi dòng code đều có trong dự án." : `${missing} dòng không có trong dự án. Xem từng dòng: cố ý thì giữ, gõ sai thì sửa.`);
