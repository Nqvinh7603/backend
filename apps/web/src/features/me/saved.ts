import type { Store } from "../progress/schema";

// Mục "Đã lưu": khoá trong store.saved là "post:<slug>" hoặc "question:<id câu>" (id giống lịch Leitner).
export type SavedKind = "post" | "question";
export type SavedEntry = { kind: SavedKind; id: string; at: number };

export function savedKey(kind: SavedKind, id: string) {
  return `${kind}:${id}`;
}

export function isSaved(store: Store, key: string) {
  const mark = store.saved?.[key];
  return Boolean(mark && !mark.off);
}

// Các mục đang lưu (bỏ tombstone và khoá lạ), mới lưu trước.
export function listSaved(store: Store): SavedEntry[] {
  const entries: SavedEntry[] = [];
  for (const [key, mark] of Object.entries(store.saved ?? {})) {
    if (mark.off) continue;
    const split = key.indexOf(":");
    const kind = key.slice(0, split);
    const id = key.slice(split + 1);
    if (split > 0 && id && (kind === "post" || kind === "question")) entries.push({ kind, id, at: mark.at });
  }
  return entries.sort((a, b) => b.at - a.at);
}
