import type { PetId, Stage } from "../garden";
import { dan } from "./dan";
import { dau } from "./dau";
import { hoi } from "./hoi";
import { lan } from "./lan";
import { mao } from "./mao";
import { mui } from "./mui";
import { ngo } from "./ngo";
import { INK, shade } from "./parts";
import { phuong } from "./phuong";
import { ran } from "./ran";
import { rong } from "./rong";
import { rua } from "./rua";
import { suu } from "./suu";
import { than } from "./than";
import { tuat } from "./tuat";
import { ty } from "./ty";
import type { Look, PetArt } from "./types";

export const PET_ART: Record<PetId, PetArt> = { ty, suu, dan, mao, rong, ran, ngo, mui, than, dau, tuat, hoi, lan, rua, phuong };

const SHELL = `<path d="M120 86c26 0 42 34 42 60 0 24-18 38-42 38s-42-14-42-38c0-26 16-60 42-60z"/>`;

function eggSvg([base, spot, band]: PetArt["egg"], prefix: string) {
  const pattern = `<path d="M70 150l12-10 12 10 13-10 13 10 13-10 12 10 13-10 12 10v14H70z" fill="${band}"/>
    <ellipse cx="120" cy="196" rx="60" ry="26" fill="${spot}" opacity=".55"/>
    <circle cx="104" cy="118" r="7" fill="${spot}"/><circle cx="136" cy="126" r="5" fill="${spot}"/><circle cx="126" cy="104" r="4" fill="${spot}"/>
    <ellipse cx="98" cy="112" rx="7" ry="15" fill="#fff" opacity=".35" transform="rotate(24 98 112)"/>`;
  return `<g fill="${base}">${SHELL}</g>${shade(`${prefix}e`, SHELL, pattern)}
    <path data-p="crack" d="M84 134l14 8 8-12 12 14 10-13 11 12 16-9" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="100" pathLength="100" display="none"/>`;
}

const CLOUD = `<g data-p="cloud" display="none">
  <path d="M52 186c-14 0-20-8-16-16 3-6 10-8 16-5 3-10 18-14 28-6 8-9 26-9 34 1 9-6 24-3 27 6 8-3 18 0 19 9 1 7-6 11-14 11z" fill="#dbe7f7"/>
  <path d="M60 180q10-8 22 0M104 178q12-8 24 1" stroke="#b7cbe8" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;

const headOf = (look: Look) => `<g data-p="head" data-o="100 124">${look.back}${look.skull}<g data-p="face">${look.face}</g></g>`;

// Khung 240×200, mặt đất y = 184. front: ngồi nhìn thẳng. withSide: thêm dáng đi sang phải (chỉ con chạy quanh trang cần).
// prefix phải khác nhau giữa các hình trên cùng một trang (id của clipPath). Kết quả là SVG tĩnh của mình, không có dữ liệu người dùng.
export function petSvg(id: PetId, stage: Stage, prefix: string, { withSide = false } = {}) {
  const art = PET_ART[id];
  if (stage === "egg") return `<svg viewBox="0 0 240 200" aria-hidden="true"><g data-p="egg" data-o="120 184">${eggSvg(art.egg, prefix)}</g></svg>`;
  const adult = stage === "adult";
  // Con trưởng thành đầu nhỏ lại so với thân.
  const headScale = adult ? 0.88 : 1;
  const front = art.make(`${prefix}f`, adult);
  const frontView = `<g data-p="front"><g transform="translate(20 0)">${front.front}
    <g transform="translate(${100 - 100 * headScale} ${128 - 128 * headScale}) scale(${headScale})">${headOf(front)}</g></g></g>`;
  if (!withSide) return `<svg viewBox="0 0 240 200" aria-hidden="true">${frontView}</svg>`;
  const side = art.make(`${prefix}s`, adult);
  const [x, y, size] = art.head;
  const scale = size * headScale;
  return `<svg viewBox="0 0 240 200" aria-hidden="true">${frontView}
    <g data-p="side" display="none">${CLOUD}${side.far}<g data-p="torso">${side.side}</g>${side.near}
    <g transform="translate(${x - 100 * scale} ${y - 84 * scale}) scale(${scale})">${headOf(side)}</g></g></svg>`;
}
