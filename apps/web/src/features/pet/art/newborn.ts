import { INK, mirror, shade } from "./parts";
import type { EggKind, Look, Newborn } from "./types";

// Lúc mới sinh (khung 240×200, mặt đất y = 184). Trứng mỗi loài một kiểu vỏ và một kiểu ổ; con đẻ con thì ngủ trong giỏ hay ổ rơm,
// đầu là đầu thật của con đó nên nhìn là biết con gì.
const EGG = `<path d="M120 74c28 0 45 36 45 64 0 26-19 42-45 42s-45-16-45-42c0-28 17-64 45-64z"/>`;

const straw = (y: number, color: string, line: string) =>
  `<path d="M48 ${y}q72 26 144 0l-10 ${180 - y}q-4 6-14 6H72q-10 0-14-6z" fill="${color}"/>
  <path d="M46 ${y + 2}l-10-6M50 ${y + 14}l-14 2M194 ${y + 2}l10-7M190 ${y + 14}l14 1M58 ${y + 12}l26 12M74 ${y + 28}l30-10M100 ${y + 14}l28 14M126 ${y + 26}l30-12M150 ${y + 12}l24 10M92 ${y + 16}l-20 14M168 ${y + 12}l-22 16" stroke="${line}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;

const NEST: Record<EggKind, string> = {
  hen: straw(152, "#e9c46f", "#c99a3d"),
  scale: `<path d="M44 184c0-14 10-22 22-20 4-10 18-12 26-4 8-8 24-8 32 0 8-8 24-6 28 4 12-4 26 6 26 20z" fill="#8fa3b5"/><path d="M58 176q8-6 16 0M100 172q10-6 20 0M150 176q8-6 16 0" stroke="#6f8396" stroke-width="3.4" stroke-linecap="round" fill="none"/>`,
  leaf: `<path d="M40 178c14-16 34-20 52-12 8-8 48-8 56 0 18-8 38-4 52 12-20 8-140 8-160 0z" fill="#5d9a5e"/><path d="M92 166c-16 0-32 4-44 12M148 166c16 0 32 4 44 12M120 162v16" stroke="#3f7c47" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  sand: `<path d="M34 184c12-20 34-26 52-22 20-8 48-8 68 0 18-4 40 2 52 22z" fill="#ecd3a0"/><path d="M58 176h.1M84 172h.1M112 170h.1M142 173h.1M172 175h.1M98 180h.1M156 181h.1" stroke="#cfae72" stroke-width="5" stroke-linecap="round"/>`,
  flame: `<path d="M44 184c-4-14 4-22 12-26 0 6 4 9 8 10 2-10 10-14 18-16-2 8 2 12 8 14 6-8 54-8 60 0 6-2 10-6 8-14 8 2 16 6 18 16 4-1 8-4 8-10 8 4 16 12 12 26z" fill="#f68f42"/><path d="M70 184c-2-8 4-12 10-14 2 5 5 6 9 6 14-6 48-6 62 0 4 0 7-1 9-6 6 2 12 6 10 14z" fill="#fbcb55"/>`,
};

function eggPattern(kind: EggKind, spot: string, band: string) {
  if (kind === "scale") {
    const row = (y: number, shift: number) => Array.from({ length: 7 }, (_, i) => `M${66 + shift + i * 16} ${y}q8 12 16 0`).join("");
    return `<path d="${row(98, 0)}${row(110, 8)}${row(122, 0)}${row(134, 8)}${row(146, 0)}" fill="none" stroke="${spot}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M120 100l12 16-12 16-12-16z" fill="${band}"/><path d="M120 106l7 10-7 10z" fill="#fff" opacity=".45"/>`;
  }
  if (kind === "leaf") return `<path d="M88 104q12 8 8 22M112 88q14 8 10 24M140 100q12 10 6 26M96 142q14 6 14 20M132 134q14 8 10 22" stroke="${spot}" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M112 88q14 8 10 24M96 142q14 6 14 20" stroke="${band}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
  if (kind === "flame") return `<path d="M72 150c6-14 14-12 16-26 8 6 10 14 8 22 8-8 10-20 8-34 12 8 18 20 16 32 8-6 10-16 8-26 10 8 14 18 12 28 6-4 8-8 8-14 8 8 12 16 14 24v40H72z" fill="${band}"/><path d="M78 164c6-8 12-8 14-18 8 6 10 12 8 18 8-4 12-14 12-22 10 6 14 14 12 22 8-4 10-8 10-14 10 6 14 10 20 16v22H78z" fill="#f68f42"/>`;
  const dots = kind === "hen" ? [[98, 108, 3], [136, 100, 2.4], [118, 124, 2.6], [146, 128, 3], [90, 136, 2.4], [130, 146, 2.6], [112, 94, 2]] : [[96, 112, 7], [138, 104, 6], [120, 132, 8], [150, 134, 6], [88, 142, 5]];
  return dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${spot}"/>`).join("");
}

export function eggSvg({ egg, colors: [base, spot, band] }: Extract<Newborn, { egg: EggKind }>, prefix: string) {
  const inside = `${eggPattern(egg, spot, band)}<path fill-rule="evenodd" d="M60 60h120v130H60zM62 118a49 62 0 1 0 98 0 49 62 0 1 0-98 0z" fill="${INK}" opacity=".1"/><path d="M90 128c1-18 8-32 18-40" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none" opacity=".5"/>`;
  return `<g data-p="egg" data-o="120 178"><g fill="${base}">${EGG}</g>${shade(`${prefix}e`, EGG, inside)}
    <path data-p="crack" d="M76 130l13 9 9-13 12 15 11-14 11 13 10-12 12 11 10-9" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="100" pathLength="100" display="none"/></g>${NEST[egg]}`;
}

export function bedSvg({ bed, cloth: [cloth, pattern], paw }: Extract<Newborn, { bed: string }>, head: string) {
  const back = bed === "basket" ? `<ellipse cx="120" cy="142" rx="74" ry="17" fill="#8a5a34"/>` : `<ellipse cx="120" cy="148" rx="74" ry="18" fill="#c99a3d"/>`;
  const weave = [0, 1, 2].map((row) => Array.from({ length: 8 }, (_, i) => `M${57 + row * 4 + i * (16 - row)} ${157 + row * 10}h${9 - row}`).join("")).join("");
  const front =
    bed === "basket"
      ? `<path d="M46 142q74 24 148 0l-12 36q-2 6-10 6H68q-8 0-10-6z" fill="#c98f55"/><path d="${weave}" stroke="#a8713c" stroke-width="4" stroke-linecap="round"/>
        <path d="M44 143q76 25 152 0" stroke="#dba66c" stroke-width="9" stroke-linecap="round" fill="none"/>`
      : straw(150, "#e9c46f", "#c99a3d");
  // Chăn vắt qua thành giỏ, hai bàn tay để ngoài chăn.
  const blanket = `<path d="M74 146q46 13 92 0l4 16q-6 6-12 1-6 7-13 2-6 6-12 1-7 6-13 1-6 6-13-1-6 5-12-1-7 5-13-1-6 4-12-2z" fill="${cloth}"/><path d="M88 156h.1M106 160h.1M124 161h.1M142 159h.1M157 154h.1" stroke="${pattern}" stroke-width="5.5" stroke-linecap="round"/>`;
  const paws = `<g transform="translate(20 0)">${mirror(`<path d="M63 147c0-7 5-10 11-10s11 3 11 10-5 9-11 9-11-2-11-9z" fill="${paw}"/>`)}</g>`;
  return `<g data-p="front">${back}<g transform="translate(41 46) scale(.79)">${head}</g>${front}${blanket}${paws}</g>`;
}

// Cùng cái giỏ hay ổ, nhưng trống: để lại một lúc khi con vật nhảy ra.
export const emptyBed = (newborn: Newborn) => `<svg viewBox="0 0 240 200">${"egg" in newborn ? NEST[newborn.egg] : bedSvg({ ...newborn, paw: "none" }, "")}</svg>`;

// Hai mảnh vỏ văng ra lúc nở.
export function shellHalves({ colors: [base, spot] }: Extract<Newborn, { egg: EggKind }>) {
  const dots = `<circle cx="26" cy="22" r="4" fill="${spot}"/><circle cx="46" cy="28" r="3.4" fill="${spot}"/>`;
  return [
    `<svg viewBox="0 0 72 52"><path d="M4 46C6 22 20 2 36 2s30 20 32 44l-11-8-10 11-11-11-11 11-10-11z" fill="${base}"/>${dots}</svg>`,
    `<svg viewBox="0 0 72 52"><path d="M4 8l11 9L25 6l11 11L47 6l10 11 11-9c1 26-12 42-32 42S3 34 4 8z" fill="${base}"/>${dots}</svg>`,
  ];
}

export const cubHead = (look: Look) => `<g data-p="head" data-o="100 124">${look.back}${look.skull}<g data-p="face">${look.face}</g></g>`;
