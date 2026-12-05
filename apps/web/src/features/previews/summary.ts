// Một dòng tóm tắt từ Markdown của đề: đoạn đầu, bỏ dấu nhấn, gộp khoảng trắng, cắt ở ranh giới từ trong 160 ký tự.
// Dùng làm mô tả SEO và là phần duy nhất của đề mà bản xem trước bài pro_only được hiện.
export const SUMMARY_MAX = 160;

export function oneLine(markdown: string, max = SUMMARY_MAX) {
  const paragraph = markdown.trim().split(/\n\s*\n/)[0] ?? "";
  const text = paragraph.replace(/\*\*|__|`|\*/g, "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}
