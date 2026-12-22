// Tách HTML của "Trả lời ngắn" thành từng mảnh để trang tự sắp xếp: câu nói đầu tiên, hình (sơ đồ hoặc bảng), 3 ý phải nói.
// Mọi câu trong src/content/interview theo đúng khuôn này (short-answer.test.ts kiểm trên Markdown); lệch khuôn thì trả null và
// trang vẽ nguyên khối như cũ.
export type ShortAnswer = { lead: string; visual: string; label: string; points: string[] };

const SHAPE = /^\s*(<p>[\s\S]*?<\/p>)\s*([\s\S]*?)\s*<p>\s*<strong>([^<]+)<\/strong>\s*<\/p>\s*<ol>([\s\S]*?)<\/ol>\s*$/;

export function splitShortAnswer(html: string): ShortAnswer | null {
  const match = SHAPE.exec(html);
  if (!match) return null;
  const points = [...match[4].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((item) => item[1].trim());
  if (points.length === 0) return null;
  return { lead: match[1], visual: match[2], label: match[3].replace(/:\s*$/, ""), points };
}
