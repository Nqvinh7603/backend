import type { Heading } from "@/features/posts/server/markdown";

// Một bài trong chương. opening: phần mở đầu của chương, chỉ bài đầu có, đứng trước tên bài. heading: chữ trong đề mục, giữ `code`.
export type ChapterStep = { id: string; title: string; opening: string; heading: string; html: string; minutes: number };

// Cùng nhịp đọc với bài viết (features/posts/server/content.ts).
const WORDS_PER_MINUTE = 220;
const TAG = /<(?:"[^"]*"|'[^']*'|[^'">])*>/g;

// Phút đọc ước lượng từ chữ và code trong HTML; chữ trong sơ đồ không tính. Không gồm thời gian tự làm bài.
export function readingMinutes(html: string) {
  const words = html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(TAG, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

// Chia HTML của chương theo đề mục cấp 2: mỗi mục là một bài. Chương không có đề mục cấp 2 là một bài không tên.
export function splitSteps(html: string, headings: Heading[]): ChapterStep[] {
  const titles = headings.filter((heading) => heading.depth === 2);
  const [first, ...rest] = html.split(/(?=<h2[ >])/);
  const hasOpening = !first.startsWith("<h2");
  const sections = hasOpening ? rest : [first, ...rest];
  if (!sections.length || sections.length !== titles.length) return [{ id: titles[0]?.id ?? "", title: titles[0]?.text ?? "", opening: "", heading: "", html, minutes: readingMinutes(html) }];
  return sections.map((section, index) => {
    const opening = index === 0 && hasOpening ? first : "";
    const [head, heading] = /^<h2(?:"[^"]*"|[^">])*>([\s\S]*?)<\/h2>/.exec(section) ?? ["", ""];
    return { id: titles[index].id, title: titles[index].text, opening, heading, html: section.slice(head.length), minutes: readingMinutes(opening + section) };
  });
}

// Neo trong địa chỉ trỏ tới bài nào: chính đề mục của bài, hoặc một neo nằm bên trong. Không thấy thì bài đầu.
export function stepOfHash(steps: ChapterStep[], hash: string) {
  let id: string;
  try {
    id = decodeURIComponent(hash.replace(/^#/, ""));
  } catch {
    return 0;
  }
  if (!id) return 0;
  const own = steps.findIndex((step) => step.id === id);
  return Math.max(0, own >= 0 ? own : steps.findIndex((step) => step.html.includes(`id="${id}"`)));
}

// ?part=2 là bài thứ hai. Thiếu, không phải số hay ngoài khoảng thì bài đầu hoặc bài cuối gần nhất.
export function stepOfParam(value: string | null, total: number) {
  const part = Number.parseInt(value ?? "", 10);
  return Number.isNaN(part) ? 0 : Math.min(Math.max(part, 1), total) - 1;
}

export const partHref = (index: number) => `?part=${index + 1}`;
