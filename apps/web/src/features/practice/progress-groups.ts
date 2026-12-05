// Gom bài cho trang Bài tập: tiến độ theo độ khó (thẻ trên cùng) và nhóm theo chủ đề (mỗi nhóm có x/y đã xong).
// Hàm thuần, dùng chung cho Java và SQL; trạng thái chưa tải (isDone trả undefined) tính là chưa xong.
import { DIFFICULTIES, type Difficulty } from "./types";

export type Tally = { done: number; total: number };
export type Group<T> = Tally & { key: string; items: T[] };

export function levelProgress<T>(items: T[], levelOf: (item: T) => Difficulty, isDone: (item: T) => boolean | undefined): Record<Difficulty, Tally> {
  const out = Object.fromEntries(DIFFICULTIES.map((level) => [level, { done: 0, total: 0 }])) as Record<Difficulty, Tally>;
  for (const item of items) {
    const tally = out[levelOf(item)];
    tally.total++;
    if (isDone(item)) tally.done++;
  }
  return out;
}

// Nhóm theo khoá, giữ thứ tự bài trong mỗi nhóm; nhóm xếp theo `order` (khoá lạ xếp cuối, theo lần gặp đầu). Nhóm rỗng bị bỏ.
export function groupItems<T>(items: T[], keyOf: (item: T) => string, isDone: (item: T) => boolean | undefined, order: readonly string[] = []): Group<T>[] {
  const groups = new Map<string, Group<T>>();
  for (const item of items) {
    const key = keyOf(item);
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { key, items: [], done: 0, total: 0 }));
    group.items.push(item);
    group.total++;
    if (isDone(item)) group.done++;
  }
  const rank = (key: string) => {
    const index = order.indexOf(key);
    return index < 0 ? order.length : index;
  };
  return [...groups.values()].sort((a, b) => rank(a.key) - rank(b.key));
}

export const percent = ({ done, total }: Tally) => (total ? Math.round((done / total) * 100) : 0);

// Tìm theo tên bài, không phân biệt hoa thường và dấu tiếng Việt ("bigdecimal", "doi soat" đều khớp).
export function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function matchesSearch(title: string, query: string) {
  const needle = normalizeSearch(query);
  return !needle || normalizeSearch(title).includes(needle);
}
