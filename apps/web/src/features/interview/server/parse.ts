// Câu hỏi trong bộ câu hỏi riêng (src/content/interview/<ngôn ngữ>/<chủ đề>/<slug>.md): ba mục H2 theo thứ tự
// Trả lời ngắn / Giải thích sâu / Mẹo trả lời (tên mục theo ngôn ngữ, nên tách theo vị trí). Hàm thuần để test được.

export type QuestionLevel = "junior" | "mid" | "senior";
export type AnswerSections = { short: string; details: string; tips: string };

const FENCE = /^(```|~~~)/;

// Tách theo các dòng "## " ngoài khối code. Phần trước mục đầu tiên (nếu có) gộp vào "Trả lời ngắn".
export function splitSections(markdown: string): AnswerSections {
  const parts: string[][] = [[]];
  let fence: string | null = null;
  for (const line of markdown.split("\n")) {
    if (FENCE.test(line)) fence = fence ? null : line.slice(0, 3);
    if (!fence && /^## /.test(line)) {
      parts.push([]);
      continue;
    }
    parts[parts.length - 1].push(line);
  }
  const [intro, short = [], details = [], ...rest] = parts;
  const text = (lines: string[]) => lines.join("\n").trim();
  return { short: [text(intro), text(short)].filter(Boolean).join("\n\n"), details: text(details), tips: rest.map(text).filter(Boolean).join("\n\n") };
}

export function isLevel(value: unknown): value is QuestionLevel {
  return value === "junior" || value === "mid" || value === "senior";
}

const LEVEL_ORDER: Record<QuestionLevel, number> = { junior: 0, mid: 1, senior: 2 };

// Thứ tự học trong một chủ đề: theo `order` của tác giả, rồi cấp độ, rồi slug cho ổn định.
export function compareQuestions(a: { order: number; level: QuestionLevel; slug: string }, b: { order: number; level: QuestionLevel; slug: string }) {
  return a.order - b.order || LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
}
