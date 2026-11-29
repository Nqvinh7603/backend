// URL phỏng vấn cũ → URL mới (301). Bảng sinh bằng scripts/build-interview-redirects.mjs (legacy-redirects.json).
// proxy.ts gọi trước cổng đăng nhập, nên khách chưa đăng nhập cũng sang URL mới rồi mới bị mời đăng nhập.
// Bảng (~200 KB) chỉ nạp khi gặp URL dưới /interview/<x>/, một lần mỗi tiến trình; trang không bao giờ đọc nó.
//
// Ba dạng được chuyển (vi ở gốc, en dưới /en):
//   /interview/<khu vực cũ>/<bài>/<câu cũ>/  câu đã chuyển → /interview/<chủ đề>/<slug mới>/; câu bị bỏ → trang chủ đề gần nhất
//   /interview/<khu vực cũ>/<bài>/           bộ câu của một bài → trang chủ đề gần nhất
//   /interview/<chủ đề>/<slug>/              câu đã đổi chủ đề (slug giữ nguyên) → chủ đề hiện tại của câu
//   /interview/<chủ đề>/<slug đã gộp/bỏ>/    → câu nhận phần gộp (hoặc câu gần nhất)
//   /interview/<khu vực cũ | chủ đề đã bỏ>/  → chủ đề thay thế
// URL đang có (chủ đề, nhóm, câu, answers/…, review, mock) không bao giờ khớp: hàm trả null và request đi tiếp như thường.
// Nhóm "database", "spring" (groups.ts) trùng tên khu vực cũ: trang nhóm thắng, /interview/database/ không còn chuyển đi.

import { isInterviewGroupId } from "./groups";

export type LegacyRedirectTable = {
  topics: string[];
  questions: [slug: string, topic: number][];
  areas: Record<string, number>;
  retired: Record<string, number>;
  removed: Record<string, number>;
  sets: Record<string, number>;
  old: Record<string, number>;
};

type Index = { table: LegacyRedirectTable; topicOf: Map<string, number> };

const SEGMENT = /^[a-z0-9-]+$/;

export function createLegacyResolver(table: LegacyRedirectTable) {
  const index: Index = { table, topicOf: new Map(table.questions) };
  return (pathname: string) => resolve(index, pathname);
}

// Chỉ các URL này mới cần tra bảng (rẻ, chạy cho mọi request trong proxy).
export function mayBeLegacyInterviewPath(pathname: string) {
  return /^(?:\/en)?\/interview\/[a-z0-9-]+\//.test(pathname.endsWith("/") ? pathname : `${pathname}/`);
}

function resolve({ table, topicOf }: Index, pathname: string): string | null {
  const match = /^(\/en)?\/interview\/(.+?)\/?$/.exec(pathname);
  if (!match) return null;
  const prefix = `${match[1] ?? ""}/interview/`;
  const parts = match[2].split("/");
  if (parts.length > 3 || !parts.every((part) => SEGMENT.test(part))) return null;
  const topic = (n: number | undefined) => (n === undefined ? null : `${prefix}${table.topics[n]}/`);
  const question = (slug: string) => {
    const n = topicOf.get(slug);
    return n === undefined ? null : `${prefix}${table.topics[n]}/${slug}/`;
  };
  const isCurrentTopic = (id: string) => table.topics.includes(id);

  if (parts.length === 1) {
    const [id] = parts;
    if (isCurrentTopic(id) || isInterviewGroupId(id)) return null;
    return topic(table.retired[id] ?? table.areas[id]);
  }

  if (parts.length === 2) {
    const [first, second] = parts;
    const current = topicOf.get(second);
    if (current !== undefined) return table.topics[current] === first ? null : question(second);
    if (Object.hasOwn(table.removed, second) && (isCurrentTopic(first) || first in table.retired)) return question(table.questions[table.removed[second]][0]);
    if (first in table.retired) return topic(table.retired[first]);
    if (first in table.areas && second in table.sets) return topic(table.sets[second]);
    return null;
  }

  const [area, post, slug] = parts;
  if (!(area in table.areas)) return null;
  const value = table.old[`${post}/${slug}`] ?? table.old[slug];
  if (value === undefined) return topic(table.sets[post] ?? table.areas[area]);
  return value >= 0 ? question(table.questions[value][0]) : topic(-1 - value);
}

let loaded: Promise<(pathname: string) => string | null> | undefined;

// Nạp bảng lần đầu cần tới (import động, một lần mỗi tiến trình, ở proxy chứ không ở trang).
export function resolveLegacyInterviewPath(pathname: string): Promise<string | null> {
  loaded ??= import("./legacy-redirects.json").then((module) => createLegacyResolver(module.default as unknown as LegacyRedirectTable));
  return loaded.then((resolver) => resolver(pathname));
}
