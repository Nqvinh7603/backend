// Chuyển động của SteelReed (13/12/2026): MỘT đường cong, ba thời lượng. CSS dùng cùng giá trị ở globals.css (--ease-out,
// --dur-fast/base/slow); file này là bản JS cho chỗ phải đếm bằng requestAnimationFrame (số đếm lên) và độ trễ so le.
// Mọi hàm ở đây thuần (không đụng DOM) trừ prefersReducedMotion, để test được.

export const EASE_OUT_CSS = "cubic-bezier(0.2, 0.7, 0.2, 1)";
export const DURATION = { fast: 120, base: 200, slow: 320 } as const;
export const STAGGER_STEP = 40;
export const STAGGER_MAX = 8;

// Bezier lập phương như CSS: P0 = (0,0), P3 = (1,1). Giải x(t) = x bằng Newton, rơi về chia đôi khi đạo hàm quá nhỏ.
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x;
      if (Math.abs(error) < 1e-6) return sampleY(t);
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    let low = 0;
    let high = 1;
    t = x;
    for (let i = 0; i < 30; i++) {
      const value = sampleX(t);
      if (Math.abs(value - x) < 1e-6) break;
      if (value < x) low = t;
      else high = t;
      t = (low + high) / 2;
    }
    return sampleY(t);
  };
}

export const easeOut = cubicBezier(0.2, 0.7, 0.2, 1);

// Độ trễ so le cho phần tử thứ `index` (đếm từ 0): 40 ms mỗi bậc, từ phần tử thứ 8 trở đi đứng chung bậc cuối,
// để danh sách dài không bắt người đọc chờ.
export function staggerDelay(index: number, step: number = STAGGER_STEP, max: number = STAGGER_MAX): number {
  if (!Number.isFinite(index) || index <= 0 || max <= 0) return 0;
  return Math.min(Math.floor(index), max - 1) * step;
}

// Giá trị tại thời điểm `elapsed` của một lần đếm từ `from` tới `to` trong `duration` ms (đã qua đường cong).
export function tweenAt(from: number, to: number, elapsed: number, duration: number, ease: (x: number) => number = easeOut): number {
  if (duration <= 0 || elapsed >= duration) return to;
  if (elapsed <= 0) return from;
  return from + (to - from) * ease(elapsed / duration);
}

type Frame = (callback: (now: number) => void) => number;

export type TweenOptions = {
  from: number;
  to: number;
  duration?: number;
  delay?: number;
  onUpdate: (value: number) => void;
  onDone?: () => void;
  // Thay được trong test.
  frame?: Frame;
  cancelFrame?: (id: number) => void;
};

// Đếm số bằng requestAnimationFrame; trả hàm huỷ. Khung đầu tiên lấy làm mốc 0, nên tab ẩn rồi hiện lại không nhảy cóc.
export function tweenNumber({ from, to, duration = DURATION.slow * 2, delay = 0, onUpdate, onDone, frame, cancelFrame }: TweenOptions): () => void {
  const request = frame ?? ((callback) => requestAnimationFrame(callback));
  const cancel = cancelFrame ?? ((id) => cancelAnimationFrame(id));
  let start: number | null = null;
  let id = 0;
  let isStopped = false;
  const tick = (now: number) => {
    if (isStopped) return;
    if (start === null) start = now;
    const elapsed = now - start - delay;
    onUpdate(tweenAt(from, to, Math.max(0, elapsed), duration));
    if (elapsed >= duration) {
      onDone?.();
      return;
    }
    id = request(tick);
  };
  id = request(tick);
  return () => {
    isStopped = true;
    cancel(id);
  };
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
