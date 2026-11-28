// Trang tóm tắt một bài (kiểu infographic): mỗi mục ## thành một ô đánh số gồm dòng Ý chính và một hình
// (sơ đồ > bảng > code ngắn > danh sách ngắn), cuối trang ba hộp Ghi nhớ / Điểm phỏng vấn / Lỗi thường gặp.
// Dựng từ Markdown gốc của bài lúc build, không cần viết thêm nội dung.
import { extractCallouts, renderCalloutBody } from "./callouts.mjs";

export type SheetSection = { title: string; lead?: string; visual?: string };
export type SheetQuestion = { question: string; answer?: string };
export type Sheet = { sections: SheetSection[]; remember: string[]; interview: SheetQuestion[]; pitfalls: string[] };
// remember/pitfalls và câu hỏi/đáp án là HTML của từng dòng. Câu viết tay dạng "Câu hỏi? → đáp án" thành thẻ tự kiểm tra.

const SKIP = /^(Bài tập|Câu hỏi phỏng vấn|Từ vựng|Ghi nhớ|Tóm tắt$|Tham khảo|Exercises|Interview questions|Useful phrases|Remember|Summary$|References)/i;
const LEAD = /^\*\*(Ý chính|Key idea):\*\*\s*/;
const MAX_CODE_LINES = 14;
const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const MAX_LIST_ITEMS = 4;

type Block = { kind: "mermaid" | "table" | "code" | "list" | "text"; lines: string[] };

// Các khối nằm trong phần chính của mục (ngoài khối Đào sâu và khối có loại), theo thứ tự xuất hiện.
function topLevelBlocks(lines: string[]) {
  const blocks: Block[] = [];
  let lead: string | undefined;
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^::::[a-z]/.test(line) || /^:::[a-z]/.test(line)) {
      depth++;
      continue;
    }
    if (line.trim() === "::::" || line.trim() === ":::") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    const fence = /^(```|~~~)(\w*)/.exec(line);
    if (fence) {
      const body: string[] = [line];
      for (i++; i < lines.length && !lines[i].startsWith(fence[1]); i++) body.push(lines[i]);
      body.push(lines[i] ?? fence[1]);
      if (depth === 0) blocks.push({ kind: fence[2] === "mermaid" ? "mermaid" : "code", lines: body });
      continue;
    }
    if (depth > 0) continue;
    if (!lead && LEAD.test(line)) lead = line.replace(LEAD, "");
    else if (line.startsWith("|")) {
      const table: string[] = [];
      for (; i < lines.length && lines[i].startsWith("|"); i++) table.push(lines[i]);
      i--;
      blocks.push({ kind: "table", lines: table });
    } else if (/^[^\s#>|:`<]/.test(line) && !/^[-*] /.test(line) && !/^\d+\. /.test(line)) {
      blocks.push({ kind: "text", lines: [line] });
    } else if (/^[-*] /.test(line)) {
      const list: string[] = [];
      for (; i < lines.length && /^([-*] |\s{2,}\S)/.test(lines[i]); i++) list.push(lines[i]);
      i--;
      blocks.push({ kind: "list", lines: list });
    }
  }
  return { lead, blocks };
}

// Đoạn mở đầu của mục con, cắt còn một–hai câu cho vừa một ô.
function shortLead(blocks: Block[]) {
  const text = blocks.find((block) => block.kind === "text")?.lines[0];
  if (!text) return undefined;
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text];
  let lead = "";
  for (const sentence of sentences) {
    if (lead && lead.length + sentence.length > 220) break;
    lead += sentence;
  }
  return lead.trim();
}

function pickVisual(blocks: Block[]) {
  const mermaid = blocks.find((block) => block.kind === "mermaid");
  if (mermaid) return mermaid.lines.join("\n");
  const table = blocks.find((block) => block.kind === "table");
  if (table) return table.lines.join("\n");
  const code = blocks.find((block) => block.kind === "code" && block.lines.length - 2 <= MAX_CODE_LINES);
  if (code) return code.lines.join("\n");
  const list = blocks.find((block) => block.kind === "list");
  if (list) return list.lines.filter((line) => /^[-*] /.test(line)).slice(0, MAX_LIST_ITEMS).join("\n");
  return undefined;
}

// Khối ::::sheet viết tay: mỗi ### là một ô (đoạn đầu là ý chính, phần còn lại là hình);
// ba ### đặc biệt (Ghi nhớ / Điểm phỏng vấn / Lỗi thường gặp, hoặc tiếng Anh) thành ba hộp cuối trang.
const BOXES = { remember: /^(Ghi nhớ|Remember)(\s|$)/i, interview: /^(Điểm phỏng vấn|Interview)/i, pitfalls: /^(Lỗi thường gặp|Common mistakes|Pitfalls)/i };

function fromHandwritten(source: string): Sheet {
  const sheet: Sheet = { sections: [], remember: [], interview: [], pitfalls: [] };
  const parts = source.split(/^### /m).slice(1);
  for (const part of parts) {
    const [titleLine, ...rest] = part.split("\n");
    const title = titleLine.trim();
    const box = (Object.keys(BOXES) as (keyof typeof BOXES)[]).find((key) => BOXES[key].test(title));
    if (box) {
      const items = rest.filter((line) => /^[-*] /.test(line)).map((line) => line.replace(/^[-*] /, ""));
      if (box === "interview") {
        sheet.interview = items.map((item) => {
          const [question, ...answer] = item.split(" → ");
          return { question: renderCalloutBody(question), answer: answer.length ? renderCalloutBody(answer.join(" → ")) : undefined };
        });
      } else sheet[box] = items.map((item) => renderCalloutBody(item));
      continue;
    }
    const text = rest.join("\n").trim();
    const blank = text.search(/\n\s*\n/);
    const lead = blank === -1 ? text : text.slice(0, blank);
    const visual = blank === -1 ? "" : text.slice(blank).trim();
    sheet.sections.push({ title, lead: lead && renderCalloutBody(lead), visual: visual && renderCalloutBody(visual) });
  }
  return sheet;
}

export function buildSheet(markdown: string): Sheet {
  const body = markdown.replace(/^---\n[\s\S]*?\n---\n/, "");
  const handwritten = /^::::sheet\n([\s\S]*?)\n::::$/m.exec(body)?.[1];
  if (handwritten) return fromHandwritten(handwritten);
  const lines = body.split("\n");
  const sections: SheetSection[] = [];
  let current: { title: string; lines: string[] } | undefined;
  let inFence = false;
  // Chỉ tách mục con khi bài có ít mục lớn (1–2); bài nhiều mục lớn thì mỗi mục lớn một ô là đủ gọn.
  const contentSections = lines.filter((line) => line.startsWith("## ") && !SKIP.test(line.slice(3).trim())).length;
  const splitSubsections = contentSections <= 2;
  const clean = (title: string) => title.replace(/^\d+(\.\d+)*\.?\s*/, "");
  const push = (title: string, lead: string | undefined, visual: string | undefined) => {
    if (lead || visual) sections.push({ title: clean(title), lead: lead && renderCalloutBody(lead), visual: visual && renderCalloutBody(visual) });
  };
  const flush = () => {
    if (!current || SKIP.test(current.title)) return;
    // Mục lớn có từ 2 mục con ### trở lên: mỗi mục con một ô (đoạn mở đầu rút gọn + một hình).
    const subStarts = current.lines.flatMap((line, index) => (line.startsWith("### ") ? [index] : []));
    if (subStarts.length >= 2 && splitSubsections) {
      const head = topLevelBlocks(current.lines.slice(0, subStarts[0]));
      if (head.lead) push(current.title, head.lead, pickVisual(head.blocks));
      subStarts.forEach((start, index) => {
        const sub = topLevelBlocks(current!.lines.slice(start + 1, subStarts[index + 1] ?? current!.lines.length));
        push(current!.lines[start].slice(4).trim(), sub.lead ?? shortLead(sub.blocks), pickVisual(sub.blocks));
      });
      return;
    }
    const { lead, blocks } = topLevelBlocks(current.lines);
    push(current.title, lead ?? shortLead(blocks), pickVisual(blocks));
  };
  for (const line of lines) {
    if (/^(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence && line.startsWith("## ")) {
      flush();
      current = { title: line.slice(3).trim(), lines: [] };
    } else current?.lines.push(line);
  }
  flush();
  // Một trang: tối đa 8 ô.
  sections.splice(8);

  const summary = /^:::summary\n([\s\S]*?)\n:::$/m.exec(body)?.[1] ?? "";
  const remember = summary
    .split("\n")
    .filter((line) => /^[-*] /.test(line))
    .slice(0, 4)
    .map((line) => renderCalloutBody(line.replace(/^[-*] /, "")));
  const callouts = extractCallouts(body);
  const interview = callouts.filter((callout) => callout.kind === "interview").slice(0, 3).map((callout) => ({ question: escapeHtml(callout.title) }));
  const pitfalls = callouts.filter((callout) => callout.kind === "pitfall").slice(0, 3).map((callout) => escapeHtml(callout.title));
  return { sections, remember, interview, pitfalls };
}

// Khối ::::lab viết tay: bài "Tự tay làm" gắn với pet project. Trả về HTML; danh sách đánh số đầu tiên là các bước để tick.
export function buildLab(markdown: string): string | undefined {
  const source = /^::::lab\n([\s\S]*?)\n::::$/m.exec(markdown)?.[1];
  return source && renderCalloutBody(source);
}
