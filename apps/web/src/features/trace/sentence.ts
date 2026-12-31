import type { Part } from "./parts";
import { changes, show } from "./replay";
import type { TraceStrings } from "./strings";
import type { Snapshot } from "./types";

const MAX_FRAGMENT = 48;

// Phần của dòng sắp chạy, khi nó chỉ là một phần của dòng (ví dụ i++ trong đầu vòng for). Cả dòng thì không cần nhắc lại.
export function fragment(lines: string[], step: Snapshot): string | undefined {
  const text = lines[step.line - 1];
  if (!text || !step.columns) return undefined;
  const part = text.slice(step.columns[0] - 1, step.columns[1] - 1).trim().replace(/;$/, "");
  const whole = text.trim().replace(/;$/, "");
  return part && part !== whole && part.length <= MAX_FRAGMENT ? part : undefined;
}

// Một câu cho mỗi bước, ghép từ dữ liệu của chính bước đó (không có mô hình ngôn ngữ nào ở đây): chuyện vừa xảy ra ở bước
// trước, rồi phần sắp chạy. Tối đa hai thay đổi được kể tên, phần còn lại gom thành một con số.
// lines: các dòng của đoạn code đã chạy, để nói rõ phần nào của dòng sắp chạy.
export function sentence(before: Snapshot | undefined, step: Snapshot, say: TraceStrings["say"], lines: string[] = []): Part[] {
  const sentences: Part[][] = [];
  const top = step.frames[step.frames.length - 1];
  if (step.caught) sentences.push(say.caught(step.caught));
  if (step.kind === "return" && top) {
    sentences.push(say.returns(top.name, show(step.returned ?? null)));
    return join(sentences);
  }
  if (step.opened && top) {
    const args = top.vars.filter(([name]) => name !== "this").map(([name, value]) => `${name} = ${show(value)}`);
    if (top.name.startsWith("static ")) sentences.push(say.statics(top.name.slice("static ".length)));
    else sentences.push(step.frames.length === 1 && !before ? say.start(top.name) : say.call(top.name, args));
  } else if (before && top && before.thread === step.thread && before.frames.length > step.frames.length && before.kind !== "return") {
    sentences.push(say.back(top.name));
  }
  const list = changes(before, step);
  for (const change of list.slice(0, 2)) {
    const owner = "id" in change ? `${change.type} #${change.id}` : "";
    if (change.kind === "size") sentences.push(say.size(owner, change.from, change.to));
    else if (change.kind === "added") sentences.push(say.added(owner, change.key === undefined ? show(change.item) : `${show(change.key)} = ${show(change.item)}`));
    else if (change.kind === "object") sentences.push(change.slot === "" ? say.text(owner, show(change.to)) : say.slot(owner, change.slot, change.from === undefined ? null : show(change.from), show(change.to)));
    else if (change.from === undefined) sentences.push(say.created(change.name, show(change.to)));
    else sentences.push(say.changed(change.name, show(change.from), show(change.to)));
  }
  if (list.length > 2) sentences.push(say.other(list.length - 2));
  if (step.printed.trim()) sentences.push(say.printed(step.printed.trim().split("\n").slice(-1)[0]));
  if (step.kind === "end") sentences.push(say.end);
  else if (step.line > 0) sentences.push(say.next(step.line, fragment(lines, step)));
  else if (top && sentences.length === 0) sentences.push(say.leaving(top.name));
  return join(sentences);
}

function join(sentences: Part[][]): Part[] {
  return sentences.flatMap((parts, index) => (index === 0 ? parts : [" ", ...parts]));
}
