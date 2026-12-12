import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { describe, expect, it } from "vitest";
import { DIAGRAM_DIR, diagramKey, normalizeDiagramSource } from "./diagram-key";

// Mọi khối ```mermaid trong nội dung phải có SVG vẽ sẵn. CI vẽ (scripts/build-diagrams.mjs) ngay trước bước test,
// nên ở CI test này bắt sơ đồ mà script không vẽ được; ở máy, nó nhắc chạy script sau khi thêm hay sửa sơ đồ.
const root = path.join(__dirname, "../../..");
const contentDirs = ["posts", "interview"].map((dir) => path.join(root, "../../src/content", dir));

function markdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    if (fs.statSync(file).isDirectory()) return markdownFiles(file);
    return /\.mdx?$/.test(name) ? [file] : [];
  });
}

describe("diagram key", () => {
  it("given the same diagram with CRLF or trailing spaces, when hashing, then the key is the same", () => {
    expect(diagramKey("flowchart TD\r\n  A --> B  \r\n")).toBe(diagramKey("flowchart TD\n  A --> B"));
    expect(normalizeDiagramSource("  x \n")).toBe("x");
  });

  it("given two different diagrams, when hashing, then the keys differ", () => {
    expect(diagramKey("flowchart TD\n A --> B")).not.toBe(diagramKey("flowchart TD\n A --> C"));
  });
});

describe("pre-rendered diagrams", () => {
  it("given every mermaid block in posts and interview content, when looking for its SVG, then the file exists", () => {
    const parser = unified().use(remarkParse).use(remarkGfm).use(remarkDirective);
    const missing: string[] = [];
    let count = 0;
    for (const file of contentDirs.flatMap(markdownFiles)) {
      const text = fs.readFileSync(file, "utf8");
      if (!text.includes("```mermaid")) continue;
      visit(parser.parse(matter(text).content), "code", (node) => {
        if (node.lang !== "mermaid") return;
        count++;
        const key = diagramKey(node.value);
        if (!fs.existsSync(path.join(root, DIAGRAM_DIR, `${key}.svg`))) missing.push(`${key} ${path.relative(root, file)}`);
      });
    }
    expect(count).toBeGreaterThan(0);
    expect(missing, "chạy: node scripts/build-diagrams.mjs").toEqual([]);
  }, 240_000); // ~1.300 file Markdown parse đầy đủ; máy build 2 CPU mất hơn 60 s (12/12/2026)
});
