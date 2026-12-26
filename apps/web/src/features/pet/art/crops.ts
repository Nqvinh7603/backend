import type { Crop } from "../garden";

// Quả của từng loại cây (khung 40×40) và cây trong vườn (khung 80×92).
const FRUIT: Record<Crop, string> = {
  // Cà phê
  java: `<ellipse cx="20" cy="22" rx="10" ry="12" fill="#c8403a"/><path d="M20 11c-3 7 3 14 0 22" stroke="#8e2a28" stroke-width="2.4" fill="none"/>
    <path d="M20 10c1-5 5-7 10-6-1 5-5 7-10 6z" fill="#4f9a5b"/>`,
  // Trà
  spring: `<path d="M20 34C8 28 7 14 14 6c8 6 11 16 6 28z" fill="#6bb45c"/><path d="M20 34c-2-12 5-20 15-22 1 11-4 19-15 22z" fill="#4f9a4b"/>
    <path d="M20 34c-1-9-3-16-5-21M20 34c3-8 7-13 11-17" stroke="#dff0d2" stroke-width="1.6" fill="none"/>`,
  // Bắp
  sql: `<path d="M20 4c8 5 10 20 5 31H15C10 24 12 9 20 4z" fill="#f6c945"/><path d="M14 14h12M13 20h14M13 26h14M17 8v26M23 8v26" stroke="#d99f22" stroke-width="1.5"/>
    <path d="M20 37C10 36 7 27 9 18c7 4 11 10 11 19zM20 37c10-1 13-10 11-19-7 4-11 10-11 19z" fill="#6bb45c"/>`,
  // Sen
  sys: `<path d="M20 33C12 26 12 14 20 6c8 8 8 20 0 27z" fill="#f7b6c5"/><path d="M20 33C9 32 5 24 5 15c8 1 14 8 15 18zM20 33c11-1 15-9 15-18-8 1-14 8-15 18z" fill="#ee8ba4"/>
    <circle cx="20" cy="30" r="4" fill="#f6c945"/>`,
};

const SOIL = `<path d="M10 88q30-14 60 0z" fill="#8a6246"/><path d="M20 86q10-5 20-4" stroke="#a87c5b" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
const EMPTY = `<path d="M14 88q26-9 52 0z" fill="#b8977b" opacity=".55"/>`;
const SPROUT = `<path d="M40 82c0-6 0-9 1-13" stroke="#4f9a4b" stroke-width="3" stroke-linecap="round"/>
  <path d="M41 70c-8 0-11-4-12-9 7-1 12 3 12 9zM41 70c0-7 5-10 12-10 0 6-4 10-12 10z" fill="#6bb45c"/>`;
const bush = (top: number) => `<path d="M40 82C39 62 41 48 40 ${top}" stroke="#4f8a4b" stroke-width="4" stroke-linecap="round" fill="none"/>
  <path d="M40 70c-14 0-20-7-21-16 13-1 20 6 21 16zM40 62c1-12 9-17 21-16 0 11-8 17-21 16zM40 50c-11-1-16-7-16-15 10 0 16 6 16 15z" fill="#6bb45c"/>
  <path d="M40 70c-5-7-11-11-17-13M40 62c5-6 10-10 17-13" stroke="#4f9a4b" stroke-width="1.8" fill="none"/>`;

export const fruitSvg = (crop: Crop) => `<svg viewBox="0 0 40 40" aria-hidden="true">${FRUIT[crop]}</svg>`;

// growth: 0 mầm, 1 cây lớn, 2 có quả; không có cây: ô đất trống.
export function plantSvg(crop?: Crop, growth: 0 | 1 | 2 = 0) {
  if (!crop) return `<svg viewBox="0 0 80 92" aria-hidden="true">${EMPTY}</svg>`;
  const fruit = (x: number, y: number, s: number) => `<g transform="translate(${x - 20 * s} ${y - 20 * s}) scale(${s})">${FRUIT[crop]}</g>`;
  const plant = growth === 0 ? SPROUT : growth === 1 ? bush(36) : bush(26) + fruit(26, 34, 0.72) + fruit(55, 36, 0.72) + fruit(40, 18, 0.9);
  return `<svg viewBox="0 0 80 92" aria-hidden="true"><g class="pet-sway">${plant}</g>${SOIL}</svg>`;
}
