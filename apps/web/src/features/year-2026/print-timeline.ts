import { DURATION, easeOut } from "@/lib/motion";

// Nhịp in tờ git log: mỗi dòng giấy đẩy lên một nấc, chấm commit bay từ thanh đếm vào nhánh, rồi chữ được quét ra từ trái sang phải.
// Dòng đầu và dòng cuối chậm, giữa nhanh dần, như máy in vào nhịp. Mọi giá trị suy từ `t` (ms đã chạy, không tính lúc tab ẩn).
const FEED = DURATION.slow;
const FLY = DURATION.slow + DURATION.fast;
const SWEEP = DURATION.slow;
const SWEEP_DELAY = DURATION.fast;
const SLOW_GAP = 640;
const FAST_GAP = 400;
const LAST_PAUSE = 420;

export function printStarts(rows: number): number[] {
  const starts: number[] = [];
  let at = 0;
  for (let row = 0; row < rows; row++) {
    if (row === rows - 1 && rows > 2) at += LAST_PAUSE;
    starts.push(at);
    const edge = Math.abs((2 * row) / Math.max(rows - 1, 1) - 1);
    at += FAST_GAP + (SLOW_GAP - FAST_GAP) * edge;
  }
  return starts;
}

export function printLength(starts: readonly number[]) {
  return (starts.at(-1) ?? 0) + SWEEP_DELAY + SWEEP;
}

const part = (t: number, start: number, length: number) => Math.min(1, Math.max(0, (t - start) / length));

// Phần giấy còn nằm trong máy (px): tờ giấy neo đáy, dịch xuống đúng chừng này.
export function paperLeft(t: number, starts: readonly number[], heights: readonly number[]) {
  return heights.reduce((left, height, row) => left + height * (1 - easeOut(part(t, starts[row], FEED))), 0);
}

export const sweep = (t: number, start: number) => part(t, start + SWEEP_DELAY, SWEEP);
export const flight = (t: number, start: number) => easeOut(part(t, start, FLY));
