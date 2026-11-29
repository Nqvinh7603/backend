// Dòng điều hướng cụm bài viết tay ở đầu bài (ngay sau frontmatter), ví dụ:
//   vi: > Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · **2. Chi phí và độ trễ LLM API** · …
//   en: > **Backend in the AI era** series: [1. Calling an LLM](/en/posts/goi-llm-tu-backend) · **2. LLM API cost and latency** · …
//   en: > Series **Algorithm interview practice**: **1. Trees and heaps** · [2. …](/en/posts/…)
// File Markdown giữ nguyên dòng này (site Astro cũ và công cụ khác vẫn đọc); app Next parse nó thành dữ liệu lúc đọc bài,
// bỏ khỏi thân bài khi render và hiện SeriesBar (đầu bài) + SeriesPager (cuối bài) thay cho bức tường link.
// Thuần, không đụng fs: dùng được ở server, client và test.

export type SeriesEntry = { slug: string; title: string; isCurrent: boolean };
export type SeriesNav = { name: string; entries: SeriesEntry[]; index: number };

const HEADS = [/^Cụm bài \*\*(.+?)\*\*:\s*(.+)$/, /^\*\*(.+?)\*\* series:\s*(.+)$/i, /^Series \*\*(.+?)\*\*:\s*(.+)$/i];
const LINK = /^\[(.+)\]\((?:\/en)?\/posts\/([^/)#?\s]+)\/?(?:[#?][^)]*)?\)$/;
const CURRENT = /^\*\*(.+)\*\*$/;
const NUMBER = /^\d+\.\s+/;

// Dòng đầu tiên có chữ của thân bài (sau frontmatter), kèm vị trí để cắt.
function firstLine(body: string): { text: string; start: number; end: number } | undefined {
  const match = /^[ \t]*\S.*$/m.exec(body);
  if (!match) return undefined;
  return { text: match[0].trim(), start: match.index, end: match.index + match[0].length };
}

// Một dòng blockquote cụm bài → dữ liệu; không phải dòng cụm bài (hay hỏng) thì undefined.
// currentSlug là slug của chính bài (mục in đậm không có link).
export function parseSeriesLine(line: string, currentSlug: string): SeriesNav | undefined {
  const text = line.trim().replace(/^>\s*/, "");
  for (const head of HEADS) {
    const match = head.exec(text);
    if (!match) continue;
    const parts = match[2].split(/\s+·\s+/).map((part) => part.trim());
    const entries: SeriesEntry[] = [];
    for (const part of parts) {
      const link = LINK.exec(part);
      const current = link ? undefined : CURRENT.exec(part);
      if (!link && !current) return undefined;
      const title = (link ? link[1] : current![1]).replace(NUMBER, "").trim();
      entries.push(link ? { slug: link[2], title, isCurrent: false } : { slug: currentSlug, title, isCurrent: true });
    }
    const index = entries.findIndex((entry) => entry.isCurrent);
    if (index < 0 || entries.filter((entry) => entry.isCurrent).length > 1) return undefined;
    return { name: match[1].trim(), entries, index };
  }
  return undefined;
}

// Dòng cụm bài ở đầu thân bài (nếu có): dữ liệu và thân bài đã bỏ dòng đó.
export function splitSeriesLine(body: string, currentSlug: string): { series?: SeriesNav; body: string } {
  const line = firstLine(body);
  if (!line || !line.text.startsWith(">")) return { body };
  const series = parseSeriesLine(line.text, currentSlug);
  if (!series) return { body };
  return { series, body: body.slice(0, line.start) + body.slice(line.end) };
}

// Dòng đầu bài trông như dòng cụm bài (để test bắt dòng viết sai cú pháp thay vì lặng lẽ hiện lại bức tường link).
export function looksLikeSeriesLine(body: string): boolean {
  const line = firstLine(body);
  return !!line && /^>\s*(Cụm bài\b|Series\b|\*\*[^*]+\*\* series\b)/i.test(line.text);
}

export function seriesNeighbors(series: SeriesNav): { prev?: SeriesEntry & { number: number }; next?: SeriesEntry & { number: number } } {
  const at = (i: number) => (i >= 0 && i < series.entries.length ? { ...series.entries[i], number: i + 1 } : undefined);
  return { prev: at(series.index - 1), next: at(series.index + 1) };
}
