// Tiến độ theo nhóm chủ đề ở trang chủ thành viên. Kho tiến độ chỉ nhớ slug câu đã học, còn trang chủ cần biết câu đó thuộc nhóm nào:
// gửi cả 729 slug xuống là ~22 KB trong HTML, nên mỗi slug gói thành mã băm CODE_LENGTH ký tự nối liền nhau (coverage.test.ts canh
// không trùng mã trong kho câu thật).
export const CODE_LENGTH = 5;

export function slugCode(slug: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < slug.length; index++) hash = Math.imul(hash ^ slug.charCodeAt(index), 0x01000193) >>> 0;
  return (hash % 36 ** CODE_LENGTH).toString(36).padStart(CODE_LENGTH, "0");
}

export const packSlugs = (slugs: readonly string[]) => slugs.map(slugCode).join("");

export function countLearned(packed: string, learned: ReadonlySet<string>): number {
  let count = 0;
  for (let at = 0; at < packed.length; at += CODE_LENGTH) if (learned.has(packed.slice(at, at + CODE_LENGTH))) count++;
  return count;
}
