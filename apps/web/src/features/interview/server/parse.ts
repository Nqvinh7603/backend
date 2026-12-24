// Câu hỏi trong bộ câu hỏi riêng (src/content/interview/<ngôn ngữ>/<chủ đề>/<slug>.md). Hai dạng đáp án, hàm thuần để test được:
// - Dạng cũ, ba mục H2 theo thứ tự: Trả lời ngắn / Giải thích sâu / Mẹo trả lời (tên mục theo ngôn ngữ, nên tách theo vị trí).
// - Dạng "ôn nhanh" (README "Cách viết đáp án", 28/11/2026): Trả lời ngắn, các mục đánh số "## 1. …", "## Tóm tắt",
//   "## Câu hỏi nối tiếp", rồi ::::deep[…]. Nhận ra nhờ có ít nhất một H2 bắt đầu bằng số ("## 1. ").
//   short = mục đầu; details = các mục giữa GIỮ NGUYÊN dòng "## " (trang hiện chúng thành H2 có neo #) cộng các khối ::::deep;
//   tips = mục cuối (câu hỏi nối tiếp) đã bỏ khối ::::deep. Khối gập vì vậy nằm ngay sau Tóm tắt, trước khung câu hỏi nối tiếp.

export type QuestionLevel = "junior" | "mid" | "senior";
export type AnswerSections = { short: string; details: string; tips: string };

// Tên câu hiện ra ở nhiều nơi chỉ nhận chữ thuần (tiêu đề trang, danh sách, kết quả tìm kiếm, thẻ chia sẻ): bỏ dấu backtick của Markdown.
export function plainTitle(title: unknown): string {
  return String(title).replaceAll("`", "");
}

const FENCE = /^(```|~~~)/;
const NUMBERED = /^##\s+\d+[.)]\s/;

type Part = { heading: string | null; lines: string[] };

// Tách theo các dòng "## " ngoài khối code. Phần trước mục đầu tiên (nếu có) gộp vào "Trả lời ngắn".
export function splitSections(markdown: string): AnswerSections {
  const parts: Part[] = [{ heading: null, lines: [] }];
  let fence: string | null = null;
  for (const line of markdown.split("\n")) {
    if (FENCE.test(line)) fence = fence ? null : line.slice(0, 3);
    if (!fence && /^## /.test(line)) {
      parts.push({ heading: line, lines: [] });
      continue;
    }
    parts[parts.length - 1].lines.push(line);
  }
  const text = (lines: string[]) => lines.join("\n").trim();
  const [intro, short = { heading: null, lines: [] }, ...others] = parts;
  const shortText = [text(intro.lines), text(short.lines)].filter(Boolean).join("\n\n");
  if (!others.some((part) => part.heading && NUMBERED.test(part.heading))) {
    const [details = { lines: [] }, ...rest] = others;
    return { short: shortText, details: text(details.lines), tips: rest.map((part) => text(part.lines)).filter(Boolean).join("\n\n") };
  }
  const last = others[others.length - 1];
  const hasTips = others.length >= 2 && !NUMBERED.test(last.heading ?? "");
  const middle = hasTips ? others.slice(0, -1) : others;
  const { kept, deep } = hasTips ? takeDeepBlocks(last.lines) : { kept: [], deep: [] };
  const details = [...middle.map((part) => [part.heading ?? "", text(part.lines)].filter(Boolean).join("\n\n")), ...deep.map(text)].filter(Boolean).join("\n\n");
  return { short: shortText, details, tips: text(kept) };
}

// Tách các khối ::::deep[…] … :::: (đóng bằng đúng số dấu hai chấm đã mở) ra khỏi một mục, bỏ qua khối code.
function takeDeepBlocks(lines: string[]) {
  const kept: string[] = [];
  const deep: string[][] = [];
  let fence: string | null = null;
  let block: string | null = null;
  for (const line of lines) {
    if (!block && FENCE.test(line)) fence = fence ? null : line.slice(0, 3);
    if (block) {
      deep[deep.length - 1].push(line);
      if (line.trim() === block) block = null;
      continue;
    }
    const open = !fence && line.match(/^(:{4,})deep\b/);
    if (open) {
      block = open[1];
      deep.push([line]);
      continue;
    }
    kept.push(line);
  }
  return { kept, deep };
}

export function isLevel(value: unknown): value is QuestionLevel {
  return value === "junior" || value === "mid" || value === "senior";
}

const LEVEL_ORDER: Record<QuestionLevel, number> = { junior: 0, mid: 1, senior: 2 };

// Thứ tự học trong một chủ đề: theo `order` của tác giả, rồi cấp độ, rồi slug cho ổn định.
export function compareQuestions(a: { order: number; level: QuestionLevel; slug: string }, b: { order: number; level: QuestionLevel; slug: string }) {
  return a.order - b.order || LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
}

// Câu trắc nghiệm của một câu phỏng vấn (frontmatter `quiz:`, README "Câu trắc nghiệm"): một câu hỏi, đúng 4 lựa chọn,
// `answer` là vị trí (0–3) của lựa chọn đúng, `why` giải thích ngắn hiện sau khi chọn. Chữ thường, `code` trong dấu backtick.
// Sai dạng thì trả null (câu đó không có trong tab Trắc nghiệm); content.test.ts chặn trường hợp này cho nội dung thật.
// `wrong` (không bắt buộc): ba dòng, vì sao từng lựa chọn sai là sai, theo thứ tự của `options` bỏ qua đáp án đúng.
export type Quiz = { question: string; options: string[]; answer: number; why: string; wrong?: string[] };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function parseQuiz(value: unknown): Quiz | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const question = text(raw.question);
  const why = text(raw.why);
  const options = Array.isArray(raw.options) ? raw.options.map(text) : [];
  const answer = raw.answer;
  if (!question || !why || options.length !== 4 || options.some((option) => !option)) return null;
  if (new Set(options.map((option) => option.toLowerCase())).size !== 4) return null;
  if (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer > 3) return null;
  const wrong = Array.isArray(raw.wrong) ? raw.wrong.map(text) : [];
  return { question, options, answer, why, ...(wrong.length === 3 && wrong.every(Boolean) ? { wrong } : {}) };
}
