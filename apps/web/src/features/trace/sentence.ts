import { changes, show } from "./replay";
import type { TraceStrings } from "./strings";
import type { Snapshot } from "./types";

// Một câu cho mỗi bước, ghép từ dữ liệu của chính bước đó (không có mô hình ngôn ngữ nào ở đây): chuyện vừa xảy ra ở dòng
// trước, rồi dòng sắp chạy. Tối đa hai thay đổi được kể tên, phần còn lại gom thành một con số.
export function sentence(before: Snapshot | undefined, step: Snapshot, say: TraceStrings["say"]): string {
  const parts: string[] = [];
  const top = step.frames[step.frames.length - 1];
  if (step.caught) parts.push(say.caught(step.caught));
  if (step.kind === "return" && top) {
    parts.push(say.returns(top.name, show(step.returned ?? null)));
    return parts.join(" ");
  }
  if (step.opened && top) {
    const args = top.vars.filter(([name]) => name !== "this").map(([name, value]) => `${name} = ${show(value)}`).join(", ");
    parts.push(step.frames.length === 1 && !before ? say.start(top.name) : say.call(top.name, args));
  } else if (before && top && before.thread === step.thread && before.frames.length > step.frames.length && before.kind !== "return") {
    parts.push(say.back(top.name));
  }
  const list = changes(before, step);
  for (const change of list.slice(0, 2)) {
    if (change.kind === "size") parts.push(say.size(`${change.type} #${change.id}`, change.from, change.to));
    else if (change.kind === "object") parts.push(change.slot === "" ? say.text(`${change.type} #${change.id}`, show(change.to)) : say.slot(`${change.type} #${change.id}`, change.slot, change.from === undefined ? null : show(change.from), show(change.to)));
    else if (change.from === undefined) parts.push(say.created(change.name, show(change.to)));
    else parts.push(say.changed(change.name, show(change.from), show(change.to)));
  }
  if (list.length > 2) parts.push(say.other(list.length - 2));
  if (step.printed.trim()) parts.push(say.printed(step.printed.trim().split("\n").slice(-1)[0]));
  if (step.kind === "end") parts.push(say.end);
  else if (step.line > 0) parts.push(say.next(step.line));
  return parts.join(" ");
}
