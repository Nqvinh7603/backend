// Mô tả thẻ (chỉ đọc): kiểu chữ của Markdown và luật "bấm vào đâu thì vào chế độ sửa".

// Cột mô tả không bao giờ rộng hơn ô lưới của nó: lưới một cột minmax(0,1fr), chữ dài và URL trần bẻ ở bất kỳ đâu (wrap-anywhere).
// Khối code là MỘT hộp (nền muted, viền kẻ tóc) tự cuộn ngang; code trong dòng giữ nền nhỏ và xuống dòng được.
export const DESCRIPTION_PROSE = [
  "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 text-desc text-foreground wrap-anywhere",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  "[&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-meta",
  "[&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:border [&_pre]:border-border [&_pre]:bg-muted [&_pre]:px-3 [&_pre]:py-2 [&_pre]:font-mono [&_pre]:text-meta [&_pre]:leading-5",
  "[&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:min-w-0 [&_li>ol]:mt-1 [&_li>ul]:mt-1 [&_li>p+p]:mt-2 [&_li+li]:mt-1",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-border-strong [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
  "[&_hr]:border-border",
].join(" ");

// Phần tử mà cú bấm thuộc về chính nó, không phải lệnh "sửa mô tả": link (mở tab mới), code và bảng (để bôi đen, cuộn ngang).
export const NO_EDIT_SELECTOR = "a, pre, code, table, button, input, textarea";

type ClickTarget = { closest(selector: string): unknown };

// Bấm vào chữ thường của mô tả thì vào chế độ sửa; bấm link, khối code, bảng hoặc vừa bôi đen chữ thì không.
export function entersEditOnClick(target: ClickTarget | null, selectedText: string): boolean {
  if (!target || selectedText.trim() !== "") return false;
  return !target.closest(NO_EDIT_SELECTOR);
}
