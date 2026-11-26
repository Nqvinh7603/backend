// Đề bài của bài tập chạy được là Markdown rất gọn (đoạn, danh sách "-", bảng "|", `code`, **đậm**), đến từ API lúc chạy.
// Dựng thành cây đơn giản rồi React vẽ ra: không dangerouslySetInnerHTML, không kéo trình dựng Markdown vào trình duyệt.
export type Inline = { kind: "text" | "code" | "strong" | "em"; value: string };
export type Block = { kind: "p"; inlines: Inline[] } | { kind: "ul"; items: Inline[][] } | { kind: "table"; head: Inline[][]; rows: Inline[][][] };

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push({ kind: "text", value: text.slice(last, match.index) });
    if (match[1] !== undefined) out.push({ kind: "code", value: match[1] });
    else if (match[2] !== undefined) out.push({ kind: "strong", value: match[2] });
    else out.push({ kind: "em", value: match[3] });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", value: text.slice(last) });
  return out;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => parseInline(cell.trim()));

export function parseStatement(markdown: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of markdown.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").filter((line) => line.trim());
    if (!lines.length) continue;
    if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
      blocks.push({ kind: "ul", items: lines.map((line) => parseInline(line.replace(/^\s*[-*]\s+/, ""))) });
    } else if (lines.every((line) => line.trim().startsWith("|"))) {
      const rows = lines.filter((line) => !/^\s*\|?\s*:?-{2,}/.test(line)).map(cells);
      blocks.push({ kind: "table", head: rows[0] ?? [], rows: rows.slice(1) });
    } else {
      blocks.push({ kind: "p", inlines: parseInline(lines.join(" ")) });
    }
  }
  return blocks;
}
