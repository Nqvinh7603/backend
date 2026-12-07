import { buildGroups, FREE_PER_TECH, matchedKeys, type QuestionItem, type QuestionMap } from "./questions";

// Bản thử cho khách (/projects/try/, 07/12/2026): khách dán file, thấy tổng số câu khớp stack nhưng chỉ đọc được 5 tên câu.
// Thứ tự lấy y như tab "Câu sẽ bị hỏi" của một hồ sơ với thành viên miễn phí: công nghệ theo techRank, trong mỗi công nghệ
// là 3 câu đầu (FREE_PER_TECH) theo thứ tự dễ trước. Đi lần lượt từng công nghệ cho tới khi đủ 5 câu, nên câu khách thấy
// luôn là câu thành viên miễn phí cũng thấy, cùng vị trí. Nhóm "Kể về dự án" (5 câu chung cho mọi dự án) không vào bản thử,
// chỉ được đếm vào tổng và hiện như một nhóm khoá ở cuối.

export const GUEST_VISIBLE = 5;

export type TeaserGroup = {
  id: string; // mã công nghệ
  total: number; // số câu của công nghệ (tính cả câu trùng với công nghệ khác)
  visible: QuestionItem[]; // câu đọc được (thuộc 5 câu bản thử)
  locked: QuestionItem[]; // câu còn lại, hiện mờ
};

export type Teaser = { total: number; story: number; groups: TeaserGroup[]; visibleCount: number };

export function buildTeaser(map: QuestionMap, stack: string[], locale: "vi" | "en", limit = GUEST_VISIBLE): Teaser {
  const [story, ...techs] = buildGroups(map, stack, {}, { isPro: false, locale });
  const shown = new Set<string>();
  for (const group of techs) {
    for (const item of group.visible.slice(0, FREE_PER_TECH)) {
      if (shown.size >= limit) break;
      shown.add(item.key);
    }
  }
  // Một câu có thể thuộc hai công nghệ (MySQL và PostgreSQL cùng chủ đề SQL): chỉ lần xuất hiện đầu được đọc.
  const seen = new Set<string>();
  const groups = techs.map((group) => {
    const visible: QuestionItem[] = [];
    const locked: QuestionItem[] = [];
    for (const item of group.items) {
      if (shown.has(item.key) && !seen.has(item.key)) {
        seen.add(item.key);
        visible.push(item);
      } else locked.push(item);
    }
    return { id: group.id, total: group.items.length, visible, locked };
  });
  return { total: matchedKeys(map, stack).size, story: story.items.length, groups, visibleCount: shown.size };
}
