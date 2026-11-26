import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DIAGRAM_DIR, diagramKey } from "../diagram-key";

// SVG vẽ sẵn của một sơ đồ (scripts/build-diagrams.mjs). Đọc từng file theo khoá khi trang cần, không nạp sẵn
// một bảng chung cho mọi trang (bảng lớn bị mỗi trang dựng sẵn đọc lại làm build tràn bộ nhớ).
// Ở image Docker, server.js chạy từ apps/web nên public/ vẫn nằm cạnh.
const dir = () => path.join(/*turbopackIgnore: true*/ process.cwd(), DIAGRAM_DIR);

export function readDiagramSvg(source: string): string | undefined {
  try {
    return fs.readFileSync(path.join(/*turbopackIgnore: true*/ dir(), `${diagramKey(source)}.svg`), "utf8").trim();
  } catch {
    return undefined;
  }
}
