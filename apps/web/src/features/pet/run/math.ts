export const between = (min: number, max: number) => min + Math.random() * (max - min);
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const pickOne = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
