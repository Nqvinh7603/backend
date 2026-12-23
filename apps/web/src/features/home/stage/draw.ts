import type { PartId } from "@/features/system-map/topology";
import { footprint, project, type Plan, type Point } from "./plan";

// Hình của một khối: danh sách đa giác, dùng chung cho SVG đứng yên và canvas đang chạy, nên hai bản không lệch nhau. Dáng và màu theo
// bìa sổ tay (notebook-cover.tsx): mảng đặc, kem + sắc nhạt của từng cuốn, không viền xám. Mỗi khối mang màu nhóm chủ đề của nó.
export type Shape = { points: readonly Point[]; fill?: string; stroke?: string; dash?: boolean };
type Rgb = readonly [number, number, number];
type Skin = { main: Rgb; deep: Rgb; light: Rgb };

const CREAM: Rgb = [255, 250, 240];
const INK: Rgb = [10, 18, 48];
const HOT: Rgb = [245, 158, 11];
const OVER: Rgb = [220, 38, 38];
const PERSON: Skin = { main: [147, 197, 253], deep: [30, 64, 175], light: [219, 234, 254] };
// Canvas không đọc được biến CSS, nên màu chép từ book-colors.css; stage.test.tsx canh hai nơi khớp nhau.
const BLUE: Skin = { main: [37, 99, 235], deep: [23, 57, 143], light: [163, 196, 253] };
const TEAL: Skin = { main: [15, 118, 110], deep: [11, 63, 59], light: [122, 223, 208] };
export const SKINS: Record<Exclude<PartId, "client">, Skin> = {
  lb: BLUE,
  api1: TEAL,
  api2: TEAL,
  redis: BLUE,
  kafka: BLUE,
  db: { main: [14, 116, 144], deep: [10, 63, 82], light: [127, 214, 234] },
  ci: { main: [3, 105, 161], deep: [10, 59, 92], light: [134, 207, 248] },
  // Không dùng màu cam ở đây: trên sơ đồ, hổ phách nghĩa là khối sắp đầy.
  worker: { main: [67, 56, 202], deep: [37, 32, 122], light: [180, 185, 251] },
};

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = ([r, g, b]: Rgb) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const up = ([x, y]: Point, z: number): Point => [x, y - z];

// Màu riêng khi còn rảnh, hổ phách khi gần đầy, đỏ khi đầy.
const heat = (cool: Rgb, level: number): Rgb => (level < 0.8 ? mix(cool, HOT, clamp((level - 0.55) / 0.08)) : mix(HOT, OVER, clamp((level - 0.8) / 0.16)));

type Look = { rise: number; level: number; lift?: number; shake?: number; time?: number };

// Hộp chữ nhật với ba mặt nhìn thấy; vẽ thêm chi tiết lên mặt trước, mặt bên và mặt trên bằng toạ độ 0..1.
function boxOf(base: readonly Point[], from: number, to: number) {
  const [back, backRight, right, left] = base;
  const shapes: Shape[] = [];
  const add = (points: Point[], color: Rgb) => shapes.push({ points, fill: css(color), stroke: css(color) });
  const quad = (a: Point, b: Point) => (s0: number, z0: number, s1: number, z1: number, color: Rgb) => {
    const z = (value: number) => from + (to - from) * value;
    add([up(lerp(a, b, s0), z(z0)), up(lerp(a, b, s1), z(z0)), up(lerp(a, b, s1), z(z1)), up(lerp(a, b, s0), z(z1))], color);
  };
  const spot = (s: number, t: number) => up(lerp(lerp(back, backRight, s), lerp(left, right, s), t), to);
  return {
    shapes,
    front: quad(left, right),
    side: quad(back, left),
    top: (s0: number, t0: number, s1: number, t1: number, color: Rgb) => add([spot(s0, t0), spot(s1, t0), spot(s1, t1), spot(s0, t1)], color),
    topShape: (points: readonly Point[], color: Rgb) => add(points.map(([s, t]) => spot(s, t)), color),
    body(front: Rgb, side: Rgb, top: Rgb) {
      this.side(0, 0, 1, 1, side);
      this.front(0, 0, 1, 1, front);
      this.top(0, 0, 1, 1, top);
      return this;
    },
  };
}

// Hình tròn xoay: chân là một vòng trên sàn. Mặt quay về phía người xem gộp thành một mảng, thêm một dải bóng bên trái.
function drum(base: readonly Point[], from: number, to: number, body: Rgb, shade: Rgb, top?: Rgb): Shape[] {
  const xs = base.map(([x]) => x);
  const [min, max] = [Math.min(...xs), Math.max(...xs)];
  const start = xs.indexOf(max);
  const rim: Point[] = [];
  for (let index = 0; index < base.length; index++) {
    const point = base[(start + index) % base.length];
    rim.push(point);
    if (point[0] === min) break;
  }
  const wall = (points: readonly Point[], color: Rgb): Shape => ({ points: [...points.map((point) => up(point, from)), ...[...points].reverse().map((point) => up(point, to))], fill: css(color), stroke: css(color) });
  const shapes = [wall(rim, body), wall(rim.filter(([x]) => x <= min + (max - min) * 0.3), shade)];
  if (top) shapes.push({ points: base.map((point) => up(point, to)), fill: css(top), stroke: css(top) });
  return shapes;
}

export function shapesOf(plan: Plan, part: PartId, { rise, level: fullness, lift = 0, shake = 0, time = 0 }: Look): Shape[] {
  const block = plan.blocks[part];
  const base = footprint(block).map(([u, v]) => {
    const [x, y] = project(plan, u, v);
    return [x + shake, y] as const;
  });
  const outline: Shape = { points: base, fill: "rgb(239 68 68 / 0.12)", stroke: "rgb(239 68 68 / 0.85)", dash: true };
  if (rise < 0.04) return [outline];
  if (part === "client") return people(plan, rise, fullness);
  const height = Math.max(3, block.height * rise);
  const level = clamp(fullness) * clamp(rise * 1.4 - 0.4);
  const { main, deep, light } = SKINS[part];
  const isWide = plan.id === "wide";
  // Bóng đặc dưới chân: khối đứng trên sàn chứ không trôi.
  const shadow: Shape = { points: base.map(([x, y]) => [x + (isWide ? 12 : 5), y + (isWide ? 9 : 6)] as const), fill: "rgb(18 38 100 / 0.24)" };
  const shapes: Shape[] = [rise < 0.9 ? outline : shadow];
  const [low, high] = [lift, lift + height];
  const slab = (from: number, to: number) => boxOf(base, low + height * from, low + height * to);

  if (part === "db") {
    // Trụ dữ liệu kem, phần đầy dâng lên trong thân như mực nước.
    shapes.push(...drum(base, low, high, CREAM, mix(CREAM, light, 0.45), level > 0.97 ? OVER : light));
    const fill = heat(main, level);
    shapes.splice(shapes.length - 1, 0, ...drum(base, low, low + height * Math.max(level, 0.05), fill, mix(fill, INK, 0.25)));
    for (const ring of [0.36, 0.68]) shapes.splice(shapes.length - 1, 0, ...drum(base, low + height * ring, low + height * ring + 3, deep, deep).slice(0, 1));
    return shapes;
  }
  if (part === "redis") {
    // Ba phiến bộ nhớ xếp chồng, so le màu.
    if (!isWide) return [...shapes, ...slab(0, 1).body(main, deep, light).shapes, ...chips(slab(0, 1), deep)];
    for (const [index, face] of [main, light, main].entries()) shapes.push(...slab(index / 3 + (index ? 0.04 : 0), (index + 1) / 3).body(face, index === 1 ? mix(light, deep, 0.35) : deep, index === 2 ? light : deep).shapes);
    return [...shapes, ...chips(slab(0, 1), deep)];
  }
  if (part === "kafka") {
    // Khay hàng đợi: sáu ô tin nhắn, ô nào có tin thì đầy.
    const tray = slab(0, 1).body(main, deep, deep);
    const filled = Math.round(level * 6);
    for (let index = 0; index < 6; index++) {
      const color = index < filled ? heat(CREAM, level) : mix(deep, main, 0.45);
      const at = 0.035 + index * 0.158;
      tray.top(at, 0.2, at + 0.13, 0.8, color);
      if (isWide) tray.front(at, 0.26, at + 0.13, 0.76, color);
    }
    return [...shapes, ...tray.shapes];
  }
  if (part === "ci") {
    // Container: hai tầng khi nhìn chéo, sóng tôn đứng.
    if (!isWide) {
      const crate = slab(0, 1).body(main, deep, light);
      for (let index = 0; index < 5; index++) crate.top(0.08 + index * 0.18, 0.15, 0.14 + index * 0.18, 0.85, main);
      return [...shapes, ...crate.shapes];
    }
    for (const [index, face] of [main, light].entries()) {
      const crate = slab(index / 2, (index + 1) / 2).body(face, index ? mix(light, deep, 0.4) : deep, index ? CREAM : deep);
      for (let rib = 0; rib < 5; rib++) crate.front(0.09 + rib * 0.18, 0.18, 0.14 + rib * 0.18, 0.82, index ? main : light);
      shapes.push(...crate.shapes);
    }
    return shapes;
  }
  const body = slab(0, 1).body(level > 0.97 ? OVER : main, deep, light);
  if (part === "api1" || part === "api2") {
    // Tủ máy chủ: ba khay, mỗi khay một đèn và một thanh tải.
    const bar = heat(light, level);
    if (isWide)
      for (let index = 0; index < 3; index++) {
        const z = 0.1 + index * 0.29;
        body.front(0.09, z, 0.91, z + 0.22, deep);
        body.front(0.15, z + 0.07, 0.23, z + 0.15, CREAM);
        body.front(0.32, z + 0.07, 0.32 + 0.52 * Math.max(0.12, clamp(level * (0.85 + index * 0.12))), z + 0.15, bar);
      }
    for (let index = 0; index < 3; index++) body.top(0.12, 0.2 + index * 0.23, 0.12 + 0.76 * (isWide ? 1 : Math.max(0.12, level)), 0.32 + index * 0.23, isWide ? main : heat(main, level));
  }
  if (part === "lb") {
    // Cổng chia tải: mũi tên hai ngả trên mặt.
    if (isWide) {
      for (const z of [0.14, 0.4, 0.66]) body.side(0.1, z, 0.9, z + 0.17, z === 0.4 ? CREAM : light);
      body.topShape([[0.2, 0.3], [0.5, 0.06], [0.8, 0.3]], deep);
      body.topShape([[0.2, 0.7], [0.8, 0.7], [0.5, 0.94]], deep);
    } else {
      body.topShape([[0.06, 0.5], [0.2, 0.12], [0.2, 0.88]], deep);
      body.topShape([[0.94, 0.5], [0.8, 0.88], [0.8, 0.12]], deep);
      body.top(0.2, 0.4, 0.8, 0.6, deep);
    }
  }
  if (part === "worker") {
    // Bánh răng quay khi có việc.
    const teeth = 8;
    const ratio = isWide ? 1 : (block.half[1] * plan.v[1]) / (block.half[0] * plan.u[0]);
    const gear = (radius: number, depth: number) =>
      Array.from({ length: teeth * 4 }, (_, index): Point => {
        const angle = ((index + 0.5) / (teeth * 4)) * 2 * Math.PI + time * 1.6;
        const reach = radius * (index % 4 < 2 ? 1 : depth);
        return [0.5 + Math.cos(angle) * reach * ratio, 0.5 + Math.sin(angle) * reach];
      });
    body.topShape(gear(0.42, 0.76), deep);
    body.topShape(gear(0.15, 1), light);
    if (isWide) {
      body.front(0.1, 0.2, 0.9, 0.42, deep);
      body.front(0.1, 0.2, 0.1 + 0.8 * Math.max(0.1, level), 0.42, heat(light, level));
      body.front(0.1, 0.58, 0.5, 0.78, CREAM);
    }
  }
  return [...shapes, ...body.shapes];
}

const chips = (box: ReturnType<typeof boxOf>, color: Rgb): Shape[] => {
  for (let index = 0; index < 3; index++) box.top(0.12 + index * 0.28, 0.25, 0.32 + index * 0.28, 0.75, index === 1 ? CREAM : color);
  return box.shapes.slice(-3);
};

// Mặt sàn: một phiến lớn, sáng hơn nền, có bề dày. Đây là mảng màu to nhất của trang.
export function floorOf(plan: Plan): Shape[] {
  const [u0, v0, u1, v1] = plan.floor;
  const base = ([[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const).map(([u, v]) => project(plan, u, v));
  return boxOf(base, plan.id === "wide" ? -26 : -10, 0).body([15, 35, 105], [12, 28, 88], [30, 58, 150]).shapes;
}

// Vòng lan ra từ chân khối khi vừa bị tắt hoặc vừa được bật lại. t đi từ 0 đến 1.
export function ringOf(plan: Plan, part: PartId, t: number): Point[] {
  const { at, half, round } = plan.blocks[part];
  const grow = 1 + t * 1.1;
  return footprint({ at, half: [half[0] * grow, half[1] * grow], round }).map(([u, v]) => project(plan, u, v));
}

// Người dùng là một nhóm chín người; bad là tỉ lệ lỗi, bao nhiêu phần lỗi thì bấy nhiêu người chuyển đỏ.
const ORDER = [4, 1, 7, 3, 5, 0, 8, 2, 6];
export function people(plan: Plan, rise: number, bad: number): Shape[] {
  const { at, half, height } = plan.blocks.client;
  const count = bad < 0.02 ? 0 : Math.max(1, Math.round(bad * 9));
  const width = plan.id === "wide" ? 11 : 7;
  return [...Array(9).keys()]
    .map((index) => {
      const spot: Point = [at[0] + ((index % 3) - 1) * half[0] * 0.72, at[1] + (Math.floor(index / 3) - 1) * half[1] * 0.72];
      return { at: project(plan, ...spot), isBad: ORDER.indexOf(index) < count, isPale: index % 2 === 0 };
    })
    .sort((a, b) => a.at[1] - b.at[1])
    .flatMap(({ at: [x, y], isBad, isPale }) => {
      const color = isBad ? OVER : isPale ? CREAM : PERSON.main;
      const tall = height * rise;
      // Vai tròn rồi tới đầu, như quân cờ.
      const shoulders = Array.from({ length: 9 }, (_, index): Point => [x - Math.cos((index / 8) * Math.PI) * width, y - tall * 0.42 - Math.sin((index / 8) * Math.PI) * tall * 0.2]);
      const head = Array.from({ length: 14 }, (_, index): Point => [x + Math.cos((index / 14) * 2 * Math.PI) * width * 0.62, y - tall * 0.84 + Math.sin((index / 14) * 2 * Math.PI) * width * 0.62]);
      return [
        { points: [[x - width, y], ...shoulders, [x + width, y]] as Point[], fill: css(color), stroke: css(mix(color, INK, 0.55)) },
        { points: head, fill: css(isBad ? mix(OVER, CREAM, 0.35) : PERSON.light), stroke: css(mix(color, INK, 0.55)) },
      ];
    });
}

export const pathOf = (points: readonly Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
