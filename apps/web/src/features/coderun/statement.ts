// Đề bài của bài tập chạy được là Markdown rất gọn (đoạn, danh sách "-", bảng "|", `code`, **đậm**), đến từ API lúc chạy.
// Dựng thành cây đơn giản rồi React vẽ ra: không dangerouslySetInnerHTML, không kéo trình dựng Markdown vào trình duyệt.
export type Inline = { kind: "text" | "code" | "strong" | "em"; value: string };
// "h": một dòng chỉ gồm chữ đậm (`**Yêu cầu**`) là tiêu đề mục của đề (Yêu cầu, Đầu vào / Đầu ra, Giới hạn…).
export type Block = { kind: "h"; text: string } | { kind: "p"; inlines: Inline[] } | { kind: "ul"; items: Inline[][] } | { kind: "table"; head: Inline[][]; rows: Inline[][][] };

const HEADING = /^\s*\*\*([^*]+)\*\*\s*:?\s*$/;
const LIMITS = /^(giới hạn|ràng buộc|constraints|limits)$/i;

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
    const heading = lines[0]?.match(HEADING);
    if (heading) {
      blocks.push({ kind: "h", text: heading[1].trim() });
      lines.shift();
    }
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

// Tách mục "Giới hạn" (và mọi thứ sau nó) ra khỏi phần đề, để giao diện đặt ví dụ trước giới hạn.
export function splitLimits(blocks: Block[]) {
  const index = blocks.findIndex((block) => block.kind === "h" && LIMITS.test(block.text));
  return index < 0 ? { main: blocks, limits: [] } : { main: blocks.slice(0, index), limits: blocks.slice(index) };
}
