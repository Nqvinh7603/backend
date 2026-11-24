// Slug từ chữ có dấu: bỏ dấu, đ thành d, chữ thường, chỉ giữ a-z0-9 nối bằng "-".
// Hàm thuần (không "server-only") để test được; markdown.ts và phần Phỏng vấn dùng chung.
export function slugify(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
