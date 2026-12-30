import type { Heading } from "@/features/posts/server/markdown";

export type ChapterStep = { id: string; title: string; html: string };

// Chia HTML của chương theo đề mục cấp 2: mỗi mục một phần đọc riêng. Phần mở đầu đi cùng mục đầu tiên.
export function splitSteps(html: string, headings: Heading[]): ChapterStep[] {
  const titles = headings.filter((heading) => heading.depth === 2);
  const [opening, ...sections] = html.split(/(?=<h2[ >])/);
  if (!html.startsWith("<h2") && sections.length) sections[0] = opening + sections[0];
  else if (opening) sections.unshift(opening);
  if (sections.length !== titles.length) return [{ id: titles[0]?.id ?? "", title: titles[0]?.text ?? "", html }];
  return sections.map((section, index) => ({ id: titles[index].id, title: titles[index].text, html: section }));
}

// Neo trong địa chỉ trỏ tới phần nào: chính đề mục của phần, hoặc một neo nằm bên trong. Không thấy thì phần đầu.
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

// ?part=2 là phần thứ hai. Thiếu, không phải số hay ngoài khoảng thì phần đầu hoặc phần cuối gần nhất.
export function stepOfParam(value: string | null, total: number) {
  const part = Number.parseInt(value ?? "", 10);
  return Number.isNaN(part) ? 0 : Math.min(Math.max(part, 1), total) - 1;
}
