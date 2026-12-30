import type { Frame, Snapshot, WireObject, WirePair, WireStep, WireTrace, WireValue } from "./types";

const STATUSES = new Set(["done", "limit", "time", "error", "compile", "exit", "nomain"]);
const KINDS = new Set(["a", "l", "s", "m", "o", "x"]);

const isValue = (value: unknown): value is WireValue => value === null || typeof value === "string" || (typeof value === "number" && Number.isInteger(value) && value > 0);
const isPairs = (value: unknown): value is WirePair[] => Array.isArray(value) && value.every((pair) => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === "string" && isValue(pair[1]));
const isObject = (value: unknown): value is WireObject => {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!Number.isInteger(item.i) || typeof item.t !== "string" || !KINDS.has(item.k as string)) return false;
  if (item.e !== undefined && !(Array.isArray(item.e) && item.e.every((entry) => isValue(entry) || (Array.isArray(entry) && entry.length === 2 && isValue(entry[0]) && isValue(entry[1]))))) return false;
  if (item.f !== undefined && !isPairs(item.f)) return false;
  return item.x === undefined || typeof item.x === "string";
};
const isStep = (value: unknown): value is WireStep => {
  if (!value || typeof value !== "object") return false;
  const step = value as Record<string, unknown>;
  if (!Number.isInteger(step.l) || !Number.isInteger(step.d) || (step.d as number) < 0) return false;
  if (step.v !== undefined && !isPairs(step.v)) return false;
  if (step.s !== undefined && !isPairs(step.s)) return false;
  if (step.h !== undefined && !(Array.isArray(step.h) && step.h.every(isObject))) return false;
  if (step.r !== undefined && !isValue(step.r)) return false;
  return [step.m, step.t, step.o, step.x, step.k].every((text) => text === undefined || typeof text === "string");
};

// Dấu vết đến từ một chương trình lạ chạy trong sandbox: kiểm hình dạng trước khi dùng, sai thì coi như không đọc được.
export function parseTrace(value: unknown): WireTrace | null {
  if (!value || typeof value !== "object") return null;
  const trace = value as Record<string, unknown>;
  if (trace.trace !== 1 || !STATUSES.has(trace.status as string) || !Array.isArray(trace.steps) || !trace.steps.every(isStep)) return null;
  const error = trace.error as Record<string, unknown> | undefined;
  if (error !== undefined && !(error && typeof error.type === "string" && typeof error.message === "string" && Number.isInteger(error.line))) return null;
  const errors = trace.errors;
  if (errors !== undefined && !(Array.isArray(errors) && errors.every((item) => item && Number.isInteger(item.line) && typeof item.message === "string"))) return null;
  return { ...(trace as unknown as WireTrace), file: typeof trace.file === "string" ? trace.file : "Main.java" };
}

function refsOf(object: WireObject): number[] {
  const refs: number[] = [];
  const add = (value: WireValue) => typeof value === "number" && refs.push(value);
  for (const entry of object.e ?? []) {
    if (Array.isArray(entry)) entry.forEach(add);
    else add(entry);
  }
  for (const [, value] of object.f ?? []) add(value);
  return refs;
}

// Các object còn tới được từ biến của luồng đang chạy, biến static và giá trị sắp trả về.
function reachable(objects: Map<number, WireObject>, roots: WireValue[]): WireObject[] {
  const seen = new Set<number>();
  const queue = roots.filter((value): value is number => typeof value === "number");
  while (queue.length) {
    const id = queue.pop() as number;
    if (seen.has(id)) continue;
    seen.add(id);
    const object = objects.get(id);
    if (object) queue.push(...refsOf(object));
  }
  return [...seen].sort((a, b) => a - b).flatMap((id) => objects.get(id) ?? []);
}

// Dựng trạng thái đầy đủ của từng bước. Thuần: cùng dấu vết luôn cho cùng kết quả.
export function replay(trace: WireTrace): Snapshot[] {
  const stacks = new Map<string, Frame[]>();
  const objects = new Map<number, WireObject>();
  let statics: WirePair[] = [];
  let out = "";
  let thread = "main";
  const snapshots: Snapshot[] = [];
  for (const step of trace.steps) {
    for (const object of step.h ?? []) objects.set(object.i, object);
    if (step.s) statics = step.s;
    out += step.o ?? "";
    if (step.k === "e") {
      // Kết thúc: giữ nguyên các ngăn của bước cuối khi chương trình bị dừng giữa chừng, để thấy nó đang ở đâu.
      const stopped = trace.status !== "done" && trace.status !== "exit";
      const frames = stopped ? (stacks.get(thread) ?? []) : [];
      const line = trace.status === "error" ? (trace.error?.line ?? 0) : 0;
      snapshots.push({ line, kind: "end", thread, frames, statics, heap: reachable(objects, [...frames.flatMap((frame) => frame.vars.map(([, value]) => value)), ...statics.map(([, value]) => value)]), out, printed: step.o ?? "", opened: false });
      continue;
    }
    thread = step.t ?? "main";
    const before = stacks.get(thread) ?? [];
    const depth = Math.max(1, step.d);
    const opened = step.m !== undefined;
    let frames: Frame[];
    if (opened) {
      frames = [...before.slice(0, depth - 1), { name: step.m as string, line: step.l, vars: step.v ?? [] }];
    } else {
      frames = before.slice(0, depth);
      const top = frames[frames.length - 1];
      if (top) frames[frames.length - 1] = { name: top.name, line: step.l, vars: step.v ?? top.vars };
      else frames.push({ name: "?", line: step.l, vars: step.v ?? [] });
    }
    stacks.set(thread, frames);
    const roots = [...frames.flatMap((frame) => frame.vars.map(([, value]) => value)), ...statics.map(([, value]) => value), ...(step.r === undefined ? [] : [step.r])];
    snapshots.push({ line: step.l, kind: step.k === "r" ? "return" : "line", thread, frames, statics, heap: reachable(objects, roots), out, printed: step.o ?? "", returned: step.k === "r" ? (step.r ?? null) : undefined, caught: step.x, opened });
  }
  return snapshots;
}

export type Change = { kind: "var"; name: string; from?: WireValue; to: WireValue } | { kind: "static"; name: string; from?: WireValue; to: WireValue } | { kind: "object"; id: number; type: string; slot: string; from?: WireValue; to: WireValue } | { kind: "size"; id: number; type: string; from: number; to: number };

const slots = (object: WireObject): [string, WireValue][] => {
  if (object.k === "o") return object.f ?? [];
  if (object.k === "m") return (object.e ?? []).map((entry) => (Array.isArray(entry) ? [show(entry[0]), entry[1]] : ["?", entry]));
  if (object.k === "x") return [["", object.x ?? ""]];
  return (object.e ?? []).map((entry, index) => [`[${index}]`, Array.isArray(entry) ? entry[1] : entry]);
};

export const show = (value: WireValue) => (value === null ? "null" : typeof value === "number" ? `#${value}` : value);

// Những gì đổi giữa hai bước liền nhau, theo thứ tự người đọc để ý: biến của hàm đang chạy, biến static, rồi object.
// Biến của hàm vừa mở không tính là "đổi" (đó là tham số). Object mới xuất hiện cũng không tính: biến trỏ tới nó đã được kể.
export function changes(before: Snapshot | undefined, after: Snapshot): Change[] {
  if (!before) return [];
  const found: Change[] = [];
  // Cùng một ngăn: ngăn trên cùng của bước này đã có ở bước trước (kể cả khi vừa quay về từ một hàm được gọi).
  const sameFrame = !after.opened && before.thread === after.thread && before.frames.length >= after.frames.length;
  if (sameFrame) {
    const old = new Map(before.frames[after.frames.length - 1]?.vars ?? []);
    for (const [name, value] of after.frames[after.frames.length - 1]?.vars ?? []) {
      if (!old.has(name)) found.push({ kind: "var", name, to: value });
      else if (old.get(name) !== value) found.push({ kind: "var", name, from: old.get(name), to: value });
    }
  }
  const oldStatics = new Map(before.statics);
  for (const [name, value] of after.statics) {
    if (oldStatics.has(name) && oldStatics.get(name) !== value) found.push({ kind: "static", name, from: oldStatics.get(name), to: value });
  }
  const oldHeap = new Map(before.heap.map((object) => [object.i, object]));
  for (const object of after.heap) {
    const old = oldHeap.get(object.i);
    if (!old || old === object) continue;
    if (old.n !== undefined && object.n !== undefined && old.n !== object.n) {
      found.push({ kind: "size", id: object.i, type: object.t, from: old.n, to: object.n });
      continue;
    }
    const was = new Map(slots(old));
    for (const [slot, value] of slots(object)) {
      if (was.get(slot) !== value) found.push({ kind: "object", id: object.i, type: object.t, slot, from: was.get(slot), to: value });
    }
  }
  return found;
}

// Khoá của các ô vừa đổi, để tô nền: "v:<tên>", "s:<tên>", "o:<id>:<ô>", "o:<id>" (cả object: đổi số phần tử).
export function changedKeys(list: Change[]): Set<string> {
  return new Set(list.map((change) => (change.kind === "var" ? `v:${change.name}` : change.kind === "static" ? `s:${change.name}` : change.kind === "size" ? `o:${change.id}` : `o:${change.id}:${change.slot}`)));
}

export { slots as objectSlots };
