import { createHash } from "node:crypto";

// Sơ đồ Mermaid được vẽ sẵn thành SVG lúc build (scripts/build-diagrams.mjs → public/diagrams/<khoá>.svg);
// markdown.ts tìm lại file bằng cùng khoá. Đổi cấu hình vẽ trong script thì tăng RENDER_VERSION: mọi khoá đổi theo,
// script vẽ lại hết và xoá file cũ.
export const DIAGRAM_RENDER_VERSION = 1;
export const DIAGRAM_DIR = "public/diagrams";

export function normalizeDiagramSource(source: string): string {
  return source.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").trim();
}

export function diagramKey(source: string): string {
  return createHash("sha256").update(`v${DIAGRAM_RENDER_VERSION}\n${normalizeDiagramSource(source)}`).digest("hex").slice(0, 16);
}
