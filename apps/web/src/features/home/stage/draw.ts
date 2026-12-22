import type { PartId } from "@/features/system-map/topology";
import { footprint, project, type Plan, type Point } from "./plan";

// Hình của một khối: danh sách đa giác, dùng chung cho SVG đứng yên và canvas đang chạy, nên hai bản không lệch nhau.
export type Shape = { points: readonly Point[]; fill?: string; stroke?: string; dash?: boolean };
type Rgb = readonly [number, number, number];

const TOP: Rgb = [70, 104, 199];
const LEFT: Rgb = [30, 52, 122];
const RIGHT: Rgb = [42, 70, 156];
const LOAD: Rgb = [59, 130, 246];
const HOT: Rgb = [217, 119, 6];
const OVER: Rgb = [220, 38, 38];
const PERSON: Rgb = [147, 197, 253];
export const EDGE = "rgb(219 234 254 / 0.55)";

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = ([r, g, b]: Rgb) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

// Xanh khi còn rảnh, hổ phách khi gần đầy, đỏ khi đầy.
const loadColor = (level: number): Rgb => (level < 0.8 ? mix(LOAD, HOT, clamp((level - 0.55) / 0.08)) : mix(HOT, OVER, clamp((level - 0.8) / 0.16)));

type Look = { rise: number; level: number; lift?: number; shake?: number };

function prism(base: readonly Point[], height: number, level: number, top: Rgb, left: Rgb, right: Rgb, load: Rgb, edge?: string): Shape[] {
  const up = (point: Point, z: number): Point => [point[0], point[1] - z];
  const xs = base.map(([x]) => x);
  const [min, span] = [Math.min(...xs), Math.max(...xs) - Math.min(...xs)];
  const shapes: Shape[] = [];
  for (let index = 0; index < base.length; index++) {
    const p = base[index];
    const q = base[(index + 1) % base.length];
    // Vòng chân đi theo chiều kim đồng hồ trên màn hình: cạnh đi từ phải sang trái là cạnh quay về phía người xem.
    if (q[0] >= p[0] - 0.01) continue;
    const tone = clamp(((p[0] + q[0]) / 2 - min) / span);
    const shade = 0.72 + tone * 0.28;
    shapes.push({ points: [p, q, up(q, height), up(p, height)], fill: css(mix(left, right, tone)), stroke: css(mix(left, right, tone)) });
    if (level > 0) shapes.push({ points: [p, q, up(q, height * level), up(p, height * level)], fill: css(mix([10, 18, 48], load, shade)), stroke: css(mix([10, 18, 48], load, shade)) });
  }
  shapes.push({ points: base.map((point) => up(point, height)), fill: css(level > 0.97 ? load : top), stroke: edge });
  return shapes;
}

export function shapesOf(plan: Plan, part: PartId, { rise, level, lift = 0, shake = 0 }: Look): Shape[] {
  const block = plan.blocks[part];
  const base = footprint(block).map(([u, v]) => {
    const [x, y] = project(plan, u, v);
    return [x + shake, y] as const;
  });
  const outline: Shape = { points: base, fill: "rgb(10 18 48 / 0.55)", stroke: "rgb(219 234 254 / 0.6)", dash: true };
  if (rise < 0.04) return [outline];
  if (part === "client") return [...people(plan, rise, level)];
  const height = Math.max(3, block.height * rise) + lift;
  return [...(rise < 0.9 ? [outline] : []), ...prism(base, height, clamp(level) * clamp(rise * 1.4 - 0.4), TOP, LEFT, RIGHT, loadColor(level), EDGE)];
}

// Vòng lan ra từ chân khối khi vừa bị tắt hoặc vừa được bật lại. t đi từ 0 đến 1.
export function ringOf(plan: Plan, part: PartId, t: number): Point[] {
  const { at, half, round } = plan.blocks[part];
  const grow = 1 + t * 1.1;
  return footprint({ at, half: [half[0] * grow, half[1] * grow], round }).map(([u, v]) => project(plan, u, v));
}

// Người dùng là một nhóm chín khối nhỏ; level ở đây là tỉ lệ lỗi, bao nhiêu phần lỗi thì bấy nhiêu người chuyển đỏ.
const ORDER = [4, 1, 7, 3, 5, 0, 8, 2, 6];
export function people(plan: Plan, rise: number, bad: number): Shape[] {
  const { at, half, height } = plan.blocks.client;
  const count = bad < 0.02 ? 0 : Math.max(1, Math.round(bad * 9));
  return [...Array(9).keys()]
    .map((index) => {
      const spot: Point = [at[0] + ((index % 3) - 1) * half[0] * 0.72, at[1] + (Math.floor(index / 3) - 1) * half[1] * 0.72];
      return { spot, isBad: ORDER.indexOf(index) < count, y: project(plan, ...spot)[1] };
    })
    .sort((a, b) => a.y - b.y)
    .flatMap(({ spot, isBad }) => {
      const base = footprint({ at: spot, half: [half[0] * 0.24, half[1] * 0.24] }).map(([u, v]) => project(plan, u, v));
      const color = isBad ? OVER : PERSON;
      return prism(base, height * rise, 0, mix(color, [255, 255, 255], 0.25), mix(color, [10, 18, 48], 0.55), mix(color, [10, 18, 48], 0.3), color);
    });
}

export const pathOf = (points: readonly Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
