// Postmortem của bài sự cố là Markdown gọn từ API: `## ` / `### ` tiêu đề, đoạn, danh sách `-` (và `1.`), bảng `|`, khối
// ``` có tên ngôn ngữ, trong dòng `code`, **đậm**, *nghiêng*. Dựng thành cây rồi React vẽ: không dangerouslySetInnerHTML.
// Phần trong dòng dùng lại parseInline của đề bài tập (features/coderun/statement.ts). Test: markdown.test.ts.
import { parseInline, type Inline } from "@/features/coderun/statement";

export type { Inline };
export type MdBlock =
  | { kind: "h2" | "h3"; text: string }
  | { kind: "p"; inlines: Inline[] }
  | { kind: "ul" | "ol"; items: Inline[][] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] }
  | { kind: "code"; lang: string; code: string };

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => parseInline(cell.trim()));
const isSeparator = (line: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);
const BULLET = /^\s*[-*]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;

export function parseMarkdown(markdown: string): MdBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MdBlock[] = [];
  let index = 0;
  const isBlank = (line: string | undefined) => line === undefined || !line.trim();
  const startsBlock = (line: string) => /^#{1,6}\s/.test(line) || line.trimStart().startsWith("```") || line.trim().startsWith("|") || BULLET.test(line) || NUMBERED.test(line);

  while (index < lines.length) {
    const line = lines[index];
    if (isBlank(line)) {
      index++;
      continue;
    }
    const fence = line.trimStart().match(/^```\s*([\w+-]*)/);
    if (fence) {
      const body: string[] = [];
      index++;
      while (index < lines.length && !lines[index].trimStart().startsWith("```")) body.push(lines[index++]);
      index++; // dấu ``` đóng (thiếu thì coi như tới hết bài)
      blocks.push({ kind: "code", lang: fence[1] || "", code: body.join("\n") });
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      // # và ## là tiêu đề mục (trang đã có tên bài là H1), từ ### trở xuống là tiêu đề con.
      blocks.push({ kind: heading[1].length <= 2 ? "h2" : "h3", text: heading[2] });
      index++;
      continue;
    }
    if (line.trim().startsWith("|")) {
      const rows: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) rows.push(lines[index++]);
      const body = rows.filter((row) => !isSeparator(row)).map(cells);
      blocks.push({ kind: "table", head: body[0] ?? [], rows: body.slice(1) });
      continue;
    }
    if (BULLET.test(line) || NUMBERED.test(line)) {
      const ordered = NUMBERED.test(line);
      const pattern = ordered ? NUMBERED : BULLET;
      const items: string[] = [];
      while (index < lines.length && !isBlank(lines[index])) {
        const current = lines[index];
        if (pattern.test(current)) items.push(current.replace(pattern, ""));
        else if (startsBlock(current)) break;
        else if (items.length) items[items.length - 1] += ` ${current.trim()}`; // dòng tiếp của cùng một ý
        index++;
      }
      blocks.push({ kind: ordered ? "ol" : "ul", items: items.map((item) => parseInline(item.trim())) });
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && !isBlank(lines[index]) && !(paragraph.length && startsBlock(lines[index]))) paragraph.push(lines[index++].trim());
    blocks.push({ kind: "p", inlines: parseInline(paragraph.join(" ")) });
  }
  return blocks;
}
