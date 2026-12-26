import type { PetId, Stage } from "../garden";
import { dan } from "./dan";
import { dau } from "./dau";
import { hoi } from "./hoi";
import { lan } from "./lan";
import { mao } from "./mao";
import { mui } from "./mui";
import { bedSvg, cubHead, eggSvg } from "./newborn";
import { ngo } from "./ngo";
import { phuong } from "./phuong";
import { ran } from "./ran";
import { rong } from "./rong";
import { rua } from "./rua";
import { suu } from "./suu";
import { tailSvg } from "./tail";
import { than } from "./than";
import { tuat } from "./tuat";
import { ty } from "./ty";
import type { PetArt } from "./types";

export const PET_ART: Record<PetId, PetArt> = { ty, suu, dan, mao, rong, ran, ngo, mui, than, dau, tuat, hoi, lan, rua, phuong };

// Con đẻ trứng thì lúc đầu là quả trứng; các con khác sơ sinh nằm ngủ trong ổ.
export const isEggLayer = (id: PetId) => "egg" in PET_ART[id].newborn;

const CLOUD = `<g data-p="cloud" display="none">
  <path d="M52 186c-14 0-20-8-16-16 3-6 10-8 16-5 3-10 18-14 28-6 8-9 26-9 34 1 9-6 24-3 27 6 8-3 18 0 19 9 1 7-6 11-14 11z" fill="#dbe7f7"/>
  <path d="M60 180q10-8 22 0M104 178q12-8 24 1" stroke="#b7cbe8" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;

// Con non: đầu to, thân thấp. Con lớn: thân cao, đầu nhỏ. chin: cằm nằm ở độ cao nào khi ngồi.
type Build = { body: [number, number]; head: number; chin: number; side: number; sideHead: number };
const BUILD: Record<Exclude<Stage, "newborn">, Build> = {
  baby: { body: [0.88, 0.8], head: 1.04, chin: 143, side: 0.82, sideHead: 1.16 },
  adult: { body: [1.04, 1.16], head: 0.84, chin: 122, side: 1, sideHead: 0.94 },
};

// data-c: tâm đầu và tỉ lệ trong khung chung, để máy chạy đưa đầu từ dáng này sang dáng kia không bị nhảy.
const placeHead = (head: string, x: number, y: number, scale: number) =>
  `<g data-p="neck" data-c="${x.toFixed(1)} ${y.toFixed(1)} ${scale.toFixed(3)}" transform="translate(${(x - 100 * scale).toFixed(1)} ${(y - 84 * scale).toFixed(1)}) scale(${scale.toFixed(3)})">${head}</g>`;

const grow = (x: number, [sx, sy]: [number, number], svg: string) =>
  `<g transform="translate(${(x * (1 - sx)).toFixed(1)} ${(184 * (1 - sy)).toFixed(1)}) scale(${sx} ${sy})">${svg}</g>`;

const asleep = (head: string) =>
  head
    .replace('data-p="open"', 'data-p="open" display="none"')
    .replace('data-p="shut" display="none"', 'data-p="shut"')
    .replace(/(data-p="arc" d="M[\d.]+ [\d.]+)q8 -9/g, "$1q8 7");

// Khung 240×200, mặt đất y = 184. front: ngồi nhìn thẳng. withSide: thêm dáng đi sang phải (chỉ con chạy quanh trang cần).
// prefix phải khác nhau giữa các hình trên cùng một trang (id của clipPath). Kết quả là SVG tĩnh của mình, không có dữ liệu người dùng.
export function petSvg(id: PetId, stage: Stage, prefix: string, { withSide = false } = {}) {
  const art = PET_ART[id];
  const frame = (svg: string) => `<svg viewBox="0 0 240 200" aria-hidden="true">${svg}</svg>`;
  if (stage === "newborn") return frame("egg" in art.newborn ? eggSvg(art.newborn, prefix) : bedSvg(art.newborn, asleep(cubHead(art.make(prefix, false)))));

  const adult = stage === "adult";
  const build = BUILD[stage];
  const front = art.make(`${prefix}f`, adult);
  const shift = (svg: string) => `<g transform="translate(20 0)">${svg}</g>`;
  const frontView = `<g data-p="front">${shift(grow(100, build.body, `${art.tail ? tailSvg(art.tail, "front") : ""}${front.front}`))}
    ${placeHead(cubHead(front), 120, build.chin - 46 * build.head, build.head)}${front.arms ? shift(grow(100, build.body, front.arms)) : ""}</g>`;
  if (!withSide) return frame(frontView);

  const side = art.make(`${prefix}s`, adult);
  const [x, y, size] = art.head;
  const body = `${art.tail && !art.crawls ? tailSvg(art.tail, "side") : ""}${side.far}<g data-p="torso">${side.side}</g>${side.near}`;
  const s = build.side;
  return frame(`${frontView}<g data-p="side" display="none">${CLOUD}${grow(112, [s, s], body)}
    ${placeHead(cubHead(side), 112 + (x - 112) * s, 184 - (184 - y) * s, size * build.sideHead * s)}</g>`);
}
