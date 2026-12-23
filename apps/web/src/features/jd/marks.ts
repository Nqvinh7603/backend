import type { JdReading, Strength } from "./read-jd";

// Cắt chữ của JD thành từng mảnh để tô: chữ thường, đoạn bỏ qua (quyền lợi, giới thiệu công ty) và từ nhận ra được. Hàm thuần,
// dùng chung cho tờ JD trên trang (paper.tsx) và hình ở trang chủ (jd-pitch.tsx, chạy ở server).
export type Piece = { text: string; start: number; kind: "plain" | "skipped" } | { text: string; start: number; kind: "mark"; skill: string; strength: Strength };

export function piecesOf(text: string, reading: JdReading): Piece[] {
  const source = text.replace(/\r\n?/g, "\n").normalize("NFC");
  const spans = [...reading.hits.map((hit) => ({ ...hit, isSkipped: false })), ...reading.skipped.map(([start, end]) => ({ start, end, skill: null, strength: "plus" as const, isSkipped: true }))].sort((a, b) => a.start - b.start);
  const pieces: Piece[] = [];
  let at = 0;
  for (const { start, end, skill, strength, isSkipped } of spans) {
    if (start < at) continue;
    if (start > at) pieces.push({ text: source.slice(at, start), start: at, kind: "plain" });
    const words = source.slice(start, end);
    pieces.push(skill ? { text: words, start, kind: "mark", skill, strength } : { text: words, start, kind: isSkipped ? "skipped" : "plain" });
    at = end;
  }
  if (at < source.length) pieces.push({ text: source.slice(at), start: at, kind: "plain" });
  return pieces;
}
