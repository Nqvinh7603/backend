// Khối ::::lab ("Tự tay làm") trong bài: nhiệm vụ, phần tự viết, các bước đánh số, rồi ba mục
// "Kết quả phải thấy" / "Thử phá" / "Agent hỏi lại bạn" (tiếng Anh: What you should see / Break it / Questions the agent asks you).
// Hàm thuần, trả Markdown thô từng phần; trang render ra HTML.

export type ParsedLab = { task: string; writeYourself?: string; steps: string[]; expected?: string; breakIt?: string; questions: string[] };

const TASK = /^\*\*(Nhiệm vụ|Task):\*\*\s*/;
const WRITE = /^\*\*(Tự viết|Write yourself):\*\*\s*/;
const SECTIONS: [keyof Pick<ParsedLab, "expected" | "breakIt">, RegExp][] = [
  ["expected", /^(Kết quả phải thấy|What you should see)/i],
  ["breakIt", /^(Thử phá|Break it)/i],
];
const QUESTIONS = /^(Agent hỏi lại bạn|Questions the agent asks you)/i;

export function labSource(markdown: string) {
  return /^::::lab\n([\s\S]*?)\n::::$/m.exec(markdown)?.[1];
}

export function parseLab(markdown: string): ParsedLab | undefined {
  const source = labSource(markdown);
  if (!source) return undefined;
  const lab: ParsedLab = { task: "", steps: [], questions: [] };
  const parts = source.split(/^### /m);
  const intro = parts[0].split("\n");
  let fence = false;
  for (const line of intro) {
    if (/^(```|~~~)/.test(line)) fence = !fence;
    const step = !fence && /^\d+\.\s+(.*)$/.exec(line);
    if (step) lab.steps.push(step[1]);
    else if (lab.steps.length && (fence || /^\s{2,}\S/.test(line) || /^(```|~~~)/.test(line))) lab.steps[lab.steps.length - 1] += `\n${line.replace(/^ {3}/, "")}`;
    else if (TASK.test(line)) lab.task = line.replace(TASK, "");
    else if (WRITE.test(line)) lab.writeYourself = line.replace(WRITE, "");
  }
  for (const part of parts.slice(1)) {
    const newline = part.indexOf("\n");
    const title = (newline === -1 ? part : part.slice(0, newline)).trim();
    const body = newline === -1 ? "" : part.slice(newline + 1).trim();
    if (QUESTIONS.test(title)) {
      lab.questions = body
        .split("\n")
        .filter((line) => /^[-*]\s+/.test(line))
        .map((line) => line.replace(/^[-*]\s+/, ""));
      continue;
    }
    const match = SECTIONS.find(([, pattern]) => pattern.test(title));
    if (match) lab[match[0]] = body;
  }
  return lab;
}

// Chữ thuần (bỏ ` và **) để hiện bước kế tiếp ở trang Hôm nay.
export function plainStep(markdown: string) {
  return markdown.split("\n")[0].replace(/`|\*\*/g, "").trim();
}
