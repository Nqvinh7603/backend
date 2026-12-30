// Dáng một mục (docs/writing-voice.md): mục `##` mở bằng một đoạn chỉ có một câu ý chính in đậm, và không có đoạn văn nào dài.
const MAX_KEY = 34;
const MAX_PARAGRAPH = 60;
const count = (text) => text.replace(/[#*`|>[\]()]+/g, " ").split(/\s+/).filter(Boolean).length;

// skip: tên các mục không cần câu ý chính. Khối `:::` (câu hỏi, tóm tắt, bài thực hành) có khuôn riêng nên bỏ qua.
export function keyLineProblems(body, skip = []) {
  const text = body.replace(/^```[\s\S]*?^```$/gm, "\u0000").replace(/^(:{3,})\w[\s\S]*?^\1$/gm, "");
  const problems = [];
  for (const section of text.split(/^(?=## )/m).filter((part) => part.startsWith("## "))) {
    const [heading, ...rest] = section.split("\n");
    const title = heading.slice(3).trim();
    if (skip.includes(title)) continue;
    const paragraphs = rest.join("\n").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
    const key = paragraphs[0] ?? "";
    if (!/^\*\*(?:(?!\*\*)[\s\S])+\*\*$/.test(key)) problems.push(`mục "${title}" chưa mở bằng một câu ý chính in đậm`);
    else if (count(key) > MAX_KEY) problems.push(`mục "${title}": câu ý chính ${count(key)} chữ, tối đa ${MAX_KEY}`);
    for (const paragraph of paragraphs.slice(1)) {
      if (/^\*\*/.test(paragraph)) problems.push(`mục "${title}": đoạn thứ hai mở bằng chữ in đậm: ${paragraph.slice(0, 40)}`);
      if (/^(?:[|>#\u0000-]|\d+\. )/.test(paragraph)) continue;
      if (count(paragraph) > MAX_PARAGRAPH) problems.push(`mục "${title}": đoạn ${count(paragraph)} chữ, tối đa ${MAX_PARAGRAPH}: ${paragraph.slice(0, 40)}`);
    }
  }
  return problems;
}
