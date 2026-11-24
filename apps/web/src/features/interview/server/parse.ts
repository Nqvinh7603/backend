import { slugify } from "../../../lib/slug";

// Câu hỏi phỏng vấn = khối :::interview[Câu hỏi]{level=…} trong bài (chỉ loại này; tradeoff/pitfall/til ở lại trong bài).
// Hàm thuần, không "server-only", để test được.

export type QuestionLevel = "junior" | "mid" | "senior";
export type ParsedQuestion = { id: string; title: string; level?: QuestionLevel; markdown: string };

const OPEN = /^:::interview\[(.+)\](?:\{([^}]*)\})?\s*$/;
const FENCE = /^(```|~~~)/;

// Id giữ đúng cách tính cũ ("interview-" + slug tiêu đề), để lịch ôn Leitner và điểm phỏng vấn thử đã lưu vẫn khớp.
export function questionId(title: string) {
  return `interview-${slugify(title)}`;
}

export function extractInterviews(markdown: string): ParsedQuestion[] {
  const questions: ParsedQuestion[] = [];
  const lines = markdown.split("\n");
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (FENCE.test(line)) fence = fence ? null : line.slice(0, 3);
    if (fence) continue;
    const open = OPEN.exec(line);
    if (!open) continue;
    const [, rawTitle, attributes = ""] = open;
    const level = /level=(junior|mid|senior)/.exec(attributes)?.[1] as QuestionLevel | undefined;
    const body: string[] = [];
    let inner: string | null = null;
    for (i++; i < lines.length; i++) {
      if (FENCE.test(lines[i])) inner = inner ? null : lines[i].slice(0, 3);
      if (!inner && lines[i].trim() === ":::") break;
      body.push(lines[i]);
    }
    const title = rawTitle.replace(/`|\*\*/g, "");
    questions.push({ id: questionId(title), title, level, markdown: body.join("\n").trim() });
  }
  return questions;
}

// Slug URL của câu hỏi: slug tiêu đề, cắt ở ranh giới từ cho gọn (tối đa `max` ký tự).
export function questionSlug(title: string, max = 72) {
  const full = slugify(title) || "cau-hoi";
  if (full.length <= max) return full;
  const cut = full.slice(0, max + 1);
  const end = cut.lastIndexOf("-");
  return (end > 20 ? cut.slice(0, end) : full.slice(0, max)).replace(/-$/, "");
}

// Slug duy nhất trong một bộ: câu trùng slug thì thêm -2, -3…
export function uniqueSlugs(titles: string[], max = 72): string[] {
  const used = new Set<string>();
  return titles.map((title) => {
    const base = questionSlug(title, max);
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    return slug;
  });
}

// Đáp án viết theo quy ước: đoạn đầu in đậm cả đoạn là câu trả lời ngắn, phần sau là chi tiết.
export function splitAnswer(markdown: string): { short?: string; details: string } {
  const text = markdown.trim();
  const match = /^\*\*([\s\S]+?)\*\*[ \t]*(?:\n\s*\n|$)/.exec(text);
  if (!match || match[1].includes("\n\n") || /\*\*/.test(match[1])) return { details: text };
  return { short: match[1].trim(), details: text.slice(match[0].length).trim() };
}
