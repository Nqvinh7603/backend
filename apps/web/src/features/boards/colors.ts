import type { CSSProperties } from "react";

// Bảng màu của bảng cá nhân (tên màu là token API giữ; mã màu chỉ ở đây). Màu chỉ là sắc gốc: nền bảng, nhãn, bìa đều
// pha sắc đó vào token bề mặt (color-mix), nên dịu và tự đúng cả sáng lẫn tối. Không mảng màu đặc nào trên bảng.
export const BOARD_COLORS = ["blue", "sky", "teal", "green", "lime", "orange", "red", "pink", "purple", "slate"] as const;
export const LABEL_COLORS = ["green", "yellow", "orange", "red", "purple", "blue", "sky", "lime", "pink", "slate"] as const;

const HEX: Record<string, string> = {
  blue: "#3b82f6",
  sky: "#0ea5e9",
  teal: "#14b8a6",
  green: "#22c55e",
  lime: "#84cc16",
  yellow: "#eab308",
  orange: "#f97316",
  red: "#ef4444",
  pink: "#ec4899",
  purple: "#8b5cf6",
  slate: "#64748b",
};

// Sắc sáng (vàng, xanh mạ) cần chữ pha đậm hơn để đọc được trên nền nhạt.
const LIGHT_HUES = new Set(["yellow", "lime"]);

export function boardHex(color: string): string {
  return HEX[color] ?? HEX.blue;
}

// Nền cả bảng: 7% sắc của bảng trên nền trang.
export function boardTint(color: string): string {
  return `color-mix(in srgb, ${boardHex(color)} 7%, var(--background))`;
}

// Ô bảng ở trang Bảng của tôi và ô màu nhỏ cạnh tên bảng.
export function tileStyle(color: string): CSSProperties {
  return { background: `color-mix(in srgb, ${boardHex(color)} 22%, var(--card))` };
}

export function swatchStyle(color: string): CSSProperties {
  return { background: `color-mix(in srgb, ${HEX[color] ?? HEX.slate} 70%, var(--card))` };
}

// Nhãn có chữ: nền nhạt pha sắc, chữ cùng sắc pha về màu chữ chính.
export function softLabel(color: string): CSSProperties {
  const hex = HEX[color] ?? HEX.slate;
  return { background: `color-mix(in srgb, ${hex} 18%, var(--card))`, color: `color-mix(in srgb, ${hex} ${LIGHT_HUES.has(color) ? 45 : 70}%, var(--foreground))` };
}

// Nhãn thu gọn (vạch 8px) và bìa thẻ: một lớp màu dịu, không đặc.
export function solidLabel(color: string): CSSProperties {
  return { background: `color-mix(in srgb, ${HEX[color] ?? HEX.slate} 72%, var(--card))` };
}

export function coverStyle(color: string): CSSProperties {
  return { background: `color-mix(in srgb, ${HEX[color] ?? HEX.slate} 38%, var(--card))` };
}

// Nắp ô bảng ở trang Bảng của tôi (23/12/2026): mảng đặc, chữ trắng ≥ 4.5:1. Chỉ ở trang danh sách; trong bảng vẫn là nền pha nhạt.
const COVER: Record<string, string> = { blue: "#1d4ed8", sky: "#0369a1", teal: "#0f766e", green: "#15803d", lime: "#4d7c0f", orange: "#c2410c", red: "#b91c1c", pink: "#be185d", purple: "#6d28d9", slate: "#475569" };
export const boardCover = (color: string): CSSProperties => ({ background: COVER[color] ?? COVER.blue });
