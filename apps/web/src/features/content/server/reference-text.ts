// Đáp án tham chiếu của một câu phỏng vấn cho AI chấm (12/12/2026): thân Markdown (Trả lời ngắn = thẻ chốt, "3 ý phải
// nói", các mục đánh số, câu hỏi nối tiếp) bỏ sơ đồ mermaid, ảnh, dòng trống thừa; cắt ở MAX_REFERENCE ký tự.
// Hàm thuần để test; API chỉ dùng nó phía server để dựng prompt, không bao giờ gửi cho trình duyệt.
export const MAX_REFERENCE = 9_000;

export function referenceText(markdown: string): string {
  const out: string[] = [];
  let fence: string | null = null;
  let skipping = false;
  for (const line of markdown.split("\n")) {
    const open = line.match(/^(```|~~~)\s*(\w+)?/);
    if (open) {
      if (!fence) {
        fence = open[1];
        skipping = open[2] === "mermaid";
        if (skipping) continue;
      } else if (line.startsWith(fence)) {
        fence = null;
        if (skipping) {
          skipping = false;
          continue;
        }
      }
    }
    if (skipping) continue;
    if (!fence && /^\s*!\[[^\]]*\]\([^)]*\)\s*$/.test(line)) continue;
    out.push(line.replace(/\s+$/, ""));
  }
  const text = out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return text.length > MAX_REFERENCE ? text.slice(0, MAX_REFERENCE) : text;
}
