import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { diagramKey, normalizeDiagramSource } from "./diagram-key";

// Mọi khối ```mermaid trong nội dung phải có SVG vẽ sẵn, commit cùng PR. Phần gom sơ đồ nằm ở một chỗ (scripts/build-diagrams.mjs
// --check, cùng bộ đọc Markdown với trang); chạy nó ở tiến trình Node riêng nhanh gấp đôi trong vitest (vitest nạp bản
// development của micromark) và CI không phải quét nội dung hai lần.
const root = path.join(__dirname, "../../..");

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
    const { status, stdout, stderr } = spawnSync(process.execPath, ["scripts/build-diagrams.mjs", "--check"], { cwd: root, encoding: "utf8" });
    expect(status, `${stderr}\nchạy: cd apps/web && node scripts/build-diagrams.mjs, rồi commit public/diagrams`).toBe(0);
    expect(Number(stdout.match(/^diagrams: (\d+) unique/m)?.[1])).toBeGreaterThan(0);
  }, 240_000);
});
