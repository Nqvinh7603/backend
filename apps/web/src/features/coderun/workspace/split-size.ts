// Kích thước các khung của màn làm bài (trái / phải, editor / console), tính bằng phần trăm, nhớ theo trình duyệt.
// Hàm thuần nhận một kho kiểu localStorage, để test được và để lỗi lưu trữ (chế độ riêng tư) không làm hỏng trang.
export type SplitStorage = Pick<Storage, "getItem" | "setItem">;
export type SplitBounds = { fallback: number; min: number; max: number };

export const SPLIT_KEYS = {
  columns: "sr-ws-columns",
  rows: "sr-ws-rows",
} as const;
export const COLUMN_SPLIT: SplitBounds = { fallback: 42, min: 26, max: 66 };
export const ROW_SPLIT: SplitBounds = { fallback: 60, min: 22, max: 84 };
// Một lần bấm mũi tên trên vạch chia dịch bao nhiêu phần trăm (Shift: gấp bốn).
export const KEY_STEP = 2;

export function clampSplit(value: number, { min, max }: SplitBounds) {
  return Math.round(Math.min(max, Math.max(min, value)) * 10) / 10;
}

export function readSplit(storage: SplitStorage | null | undefined, key: string, bounds: SplitBounds) {
  try {
    const raw = storage?.getItem(key);
    if (raw === null || raw === undefined || raw.trim() === "") return bounds.fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? clampSplit(value, bounds) : bounds.fallback;
  } catch {
    return bounds.fallback;
  }
}

export function writeSplit(storage: SplitStorage | null | undefined, key: string, value: number, bounds: SplitBounds) {
  const clamped = clampSplit(value, bounds);
  try {
    storage?.setItem(key, String(clamped));
  } catch {
    // Không lưu được thì kích thước chỉ sống trong trang này.
  }
  return clamped;
}

// Vị trí con trỏ (px) trong khung (px) đổi ra phần trăm của khung đầu tiên.
export function splitFromPointer(offset: number, length: number, bounds: SplitBounds) {
  if (!(length > 0)) return bounds.fallback;
  return clampSplit((offset / length) * 100, bounds);
}

// Bàn phím trên vạch chia (role="separator"): mũi tên dịch, Home / End về biên, Enter về mặc định. null = phím không liên quan.
export function splitFromKey(current: number, key: string, shift: boolean, orientation: "vertical" | "horizontal", bounds: SplitBounds) {
  const step = shift ? KEY_STEP * 4 : KEY_STEP;
  const back = orientation === "vertical" ? "ArrowLeft" : "ArrowUp";
  const forward = orientation === "vertical" ? "ArrowRight" : "ArrowDown";
  if (key === back) return clampSplit(current - step, bounds);
  if (key === forward) return clampSplit(current + step, bounds);
  if (key === "Home") return bounds.min;
  if (key === "End") return bounds.max;
  if (key === "Enter") return bounds.fallback;
  return null;
}
