import { slugify } from "@/lib/slug";

export type SearchItem = { title: string; href: string; group: string };
export type Indexed = SearchItem & { key: string };
export const keyOf = (item: SearchItem) => slugify(item.title).replaceAll("-", " ");

// Lọc của bảng lệnh: không dấu ("giao dich" ra "giao dịch"), mọi từ phải có mặt, tiêu đề bắt đầu bằng từ tìm xếp trước.
export function searchItems(all: Indexed[], query: string) {
  const terms = slugify(query).split("-").filter(Boolean);
  if (!terms.length) return all;
  const hits: [Indexed, number][] = [];
  for (const item of all) {
    if (!terms.every((term) => item.key.includes(term))) continue;
    hits.push([item, item.key.startsWith(terms[0]) ? 0 : 1]);
  }
  return hits.sort((a, b) => a[1] - b[1]).map(([item]) => item);
}
