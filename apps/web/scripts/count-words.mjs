// Usage (repo root): node apps/web/scripts/count-words.mjs src/content/posts/vi/<slug>.md [...]  -> raw and visible word counts
// visible = minus frontmatter, fenced code/mermaid, ::::deep/sheet/lab blocks, vocab section
import { readFileSync } from "node:fs";
const words = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
function visible(src) {
  const lines = src.replace(/^---\n[\s\S]*?\n---\n/, "").split("\n");
  const out = []; let fence = null, block = null, vocab = false;
  for (const l of lines) {
    if (fence) { if (l.trim().startsWith(fence)) fence = null; continue; }
    const f = l.trim().match(/^(`{3,}|~{3,})/); if (f) { fence = f[1]; continue; }
    if (vocab) { if (/^## /.test(l) || /^---\s*$/.test(l)) vocab = false; else continue; }
    if (/^## (Từ vựng tiếng Anh|Useful phrases for interviews|English vocabulary)/.test(l)) { vocab = true; continue; }
    // A block closes on a fence of the same length, so a :::::deep (five colons) can hold ::::deep blocks.
    if (block) { if (l.trim() === block) block = null; continue; }
    const b = l.match(/^(:{4,})(deep|sheet|lab)\b/); if (b) { block = b[1]; continue; }
    out.push(l);
  }
  return out.join("\n");
}
for (const p of process.argv.slice(2)) {
  const s = readFileSync(p, "utf8");
  console.log(`${p.split("/posts/")[1] ?? p}\traw=${words(s)}\tvisible=${words(visible(s))}`);
}
