// Đọc một bài học: dùng chung cho scripts/learn/check.mjs và trang bài (apps/web/src/features/learn/server).
import { createHash } from "node:crypto";

// Ba mục cuối là chỗ cố định của trang bài. Các mục phía trên đặt tên theo nội dung bài (docs/writing-voice.md).
export const CLOSING = {
  vi: ["Tự làm", "Tự kiểm tra", "Khi phỏng vấn hỏi"],
  en: ["Your turn", "Check yourself", "When an interviewer asks"],
};

// Bộ đề mục cũ, từng nằm y hệt trong hơn 70 bài.
export const TEMPLATE = {
  vi: ["Nói dễ hiểu", "Viết thử", "Bên trong máy", "Chỗ hay sai"],
  en: ["In plain words", "Try it", "Inside the machine", "Common mistakes"],
};

export function frontmatterOf(text) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) return { data: {}, body: text };
  const data = Object.fromEntries(match[1].split("\n").filter((line) => line.includes(":")).map((line) => [line.slice(0, line.indexOf(":")).trim(), line.slice(line.indexOf(":") + 1).trim().replace(/^"(.*)"$/, "$1")]));
  return { data, body: text.slice(match[0].length) };
}

// Mọi khối ``` của bài: ngôn ngữ, chế độ (run | trace | fails), stdin, code, dòng bắt đầu.
export function blocksOf(body) {
  return [...body.matchAll(/^```([\w-]*)([^\n]*)\n([\s\S]*?)^```$/gm)].map((match) => {
    const meta = match[2].trim();
    return {
      lang: match[1],
      mode: /^(run|trace|fails)\b/.exec(meta)?.[1] ?? null,
      stdin: (/stdin="([^"]*)"/.exec(meta)?.[1] ?? "").replaceAll("\\n", "\n"),
      code: match[3],
      line: body.slice(0, match.index).split("\n").length,
    };
  });
}

export const traceKey = (block) => createHash("sha256").update(`${block.stdin}\n${block.code.trimEnd()}`).digest("hex").slice(0, 12);

export const wordsOf = (body) => body.replace(/^```[\s\S]*?^```/gm, "").replace(/\]\(https?:[^)]*\)/g, "]").replace(/[#*`|>[\]():-]+/g, " ").split(/\s+/).filter(Boolean).length;
