// Công cụ dựng telemetry ghi sẵn cho incident labs: số giả nhưng tất định (seed cố định), để mỗi lần chạy lại ra đúng file cũ.
// Mỗi lab là một file labs/<slug>.mjs export default ({ lib }) => ({ metrics, logs }); generate.mjs ghi metrics.json, logs.json.

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    between: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    pick: (items) => items[Math.floor(next() * items.length)],
    chance: (p) => next() < p,
    // Nhiễu quanh 1 (±spread), cho số liệu không phẳng lì.
    jitter: (spread) => 1 + (next() * 2 - 1) * spread,
    hex: (n) => Array.from({ length: n }, () => Math.floor(next() * 16).toString(16)).join(""),
  };
}

// Trục thời gian: start (ISO, UTC), stepSec, points. t(i) trả Date của điểm i; at("12:06") trả chỉ số gần nhất.
export function timeline({ start, stepSec, points }) {
  const t0 = Date.parse(start);
  const t = (i) => new Date(t0 + i * stepSec * 1000);
  const index = (iso) => Math.round((Date.parse(iso) - t0) / 1000 / stepSec);
  return { start, stepSec, points, t, index, iso: (i) => t(i).toISOString() };
}

// 0 → 1 trong [from, from + rampPoints), 1 tới to, rồi 1 → 0 trong rampDownPoints. Dùng để trộn "bình thường" và "sự cố".
export function window(i, from, to, rampPoints = 2, rampDownPoints = 2) {
  if (i < from || i >= to + rampDownPoints) return 0;
  if (i < from + rampPoints) return (i - from + 1) / (rampPoints + 1);
  if (i < to) return 1;
  return 1 - (i - to + 1) / (rampDownPoints + 1);
}

export const lerp = (a, b, k) => a + (b - a) * k;

export function round(value, digits = 1) {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

export function series(id, label, points, fn, digits = 1) {
  return { id, label, values: Array.from({ length: points }, (_, i) => round(Math.max(0, fn(i)), digits)) };
}

// Thời điểm ngẫu nhiên (ISO, ms) trong khoảng [fromIso, toIso).
export function timesBetween(r, fromIso, toIso, count) {
  const a = Date.parse(fromIso);
  const b = Date.parse(toIso);
  return Array.from({ length: count }, () => new Date(a + Math.floor(r.next() * (b - a))).toISOString());
}

export function sortLogs(entries) {
  return entries.sort((x, y) => (x.ts < y.ts ? -1 : x.ts > y.ts ? 1 : 0));
}
