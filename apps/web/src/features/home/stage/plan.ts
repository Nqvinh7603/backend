import { PARTS, type PartId } from "@/features/system-map/topology";

// Mặt bằng của sân khấu: cùng hệ thống với bản đồ phẳng (topology.ts), nhưng dựng thành khối trên mặt sàn. Toạ độ sàn (u, v) chiếu
// xuống khung w × h bằng hai vectơ; `wide` nhìn chéo từ góc, `tall` (điện thoại) nhìn gần thẳng để khối đủ to cho ngón tay.
export type Point = readonly [number, number];
type Block = { at: Point; half: Point; height: number; round?: boolean };
export type Plan = { id: "wide" | "tall"; w: number; h: number; origin: Point; u: Point; v: Point; floor: readonly [number, number, number, number]; blocks: Record<PartId, Block>; bus: { in: (to: Point) => Point[]; out: (from: Point, to: Point) => Point[] } };

export const WIDE: Plan = {
  id: "wide",
  w: 1180,
  h: 640,
  origin: [-6, 464],
  u: [94, -41],
  v: [48, 42],
  floor: [-0.85, -0.85, 10.2, 5.2],
  blocks: {
    client: { at: [0.3, 1.75], half: [0.72, 0.72], height: 40 },
    lb: { at: [2.1, 2], half: [0.26, 0.8], height: 84 },
    api1: { at: [4.3, 0], half: [0.64, 0.58], height: 88 },
    ci: { at: [4.98, 1.75], half: [0.46, 0.44], height: 48 },
    api2: { at: [4.2, 4], half: [0.64, 0.58], height: 88 },
    redis: { at: [6.75, 0], half: [0.76, 0.58], height: 62 },
    db: { at: [7.05, 2.1], half: [0.76, 0.76], height: 108, round: true },
    kafka: { at: [7.1, 4], half: [1.05, 0.46], height: 58 },
    worker: { at: [9.2, 4], half: [0.56, 0.52], height: 54 },
  },
  bus: {
    in: (to) => [[3.15, 2], [3.15, to[1]]],
    out: (from, to) => (from[1] === to[1] ? [] : [[5.55, from[1]], [5.55, to[1]]]),
  },
};

export const TALL: Plan = {
  id: "tall",
  w: 390,
  h: 460,
  origin: [76, 98],
  u: [115, -13],
  v: [8, 108],
  floor: [-0.55, -0.42, 2.52, 3.32],
  blocks: {
    client: { at: [0.02, -0.02], half: [0.36, 0.27], height: 26 },
    lb: { at: [2, 0], half: [0.43, 0.13], height: 46 },
    api1: { at: [0, 1], half: [0.43, 0.15], height: 46 },
    ci: { at: [1, 1], half: [0.43, 0.15], height: 46 },
    api2: { at: [2, 1], half: [0.43, 0.15], height: 46 },
    redis: { at: [0, 2], half: [0.43, 0.15], height: 46 },
    db: { at: [1, 2], half: [0.43, 0.19], height: 52, round: true },
    kafka: { at: [2, 2], half: [0.43, 0.15], height: 46 },
    worker: { at: [1, 3], half: [0.43, 0.15], height: 46 },
  },
  bus: {
    in: (to) => [[2, 0.33], [to[0], 0.33]],
    out: (from, to) => [[from[0], 1.33], [to[0], 1.33]],
  },
};

export const project = (plan: Plan, u: number, v: number, z = 0): Point => [plan.origin[0] + u * plan.u[0] + v * plan.v[0], plan.origin[1] + u * plan.u[1] + v * plan.v[1] - z];

// Chân khối theo vòng: hình chữ nhật, hoặc đa giác 44 cạnh cho PostgreSQL (hình trụ).
export function footprint({ at: [u, v], half: [a, b], round }: Pick<Block, "at" | "half" | "round">): Point[] {
  if (!round) return [[u - a, v - b], [u + a, v - b], [u + a, v + b], [u - a, v + b]];
  return Array.from({ length: 44 }, (_, index) => {
    const angle = (index / 44) * 2 * Math.PI;
    return [u + Math.cos(angle) * a, v + Math.sin(angle) * b] as const;
  });
}

// Đường đi của gói tin giữa hai khối, là chuỗi điểm trên sàn.
export type Route = { points: Point[]; ends: number[]; length: number };
const ROUTES: readonly (readonly [PartId, PartId])[] = [["client", "lb"], ["lb", "api1"], ["lb", "api2"], ["api1", "redis"], ["api1", "db"], ["api1", "kafka"], ["api2", "redis"], ["api2", "db"], ["api2", "kafka"], ["redis", "db"], ["kafka", "worker"]];

export function routesOf(plan: Plan) {
  return new Map(
    ROUTES.map(([from, to]) => {
      const a = plan.blocks[from].at;
      const b = plan.blocks[to].at;
      const middle = from === "lb" ? plan.bus.in(b) : from === "client" ? [] : from === "kafka" ? (a[1] === b[1] ? [] : [[a[0], b[1]] as const]) : plan.bus.out(a, b);
      const points = [a, ...middle, b];
      let length = 0;
      // Đo theo điểm ảnh của khung chứ không theo ô sàn, để gói tin chạy đều ở mọi hướng.
      const ends = points.slice(1).map((point, index) => {
        const [x1, y1] = project(plan, ...points[index]);
        const [x2, y2] = project(plan, ...point);
        return (length += Math.hypot(x2 - x1, y2 - y1));
      });
      return [`${from}>${to}`, { points: points.map((point) => project(plan, ...point)), ends, length }] as const;
    }),
  );
}

export const byDepth = (plan: Plan): PartId[] => [...PARTS].sort((a, b) => project(plan, ...plan.blocks[a].at)[1] - project(plan, ...plan.blocks[b].at)[1]);

// Khung bấm của một khối trong khung w × h: bao trọn khối lúc đứng.
export function hitBox(plan: Plan, part: PartId) {
  const block = plan.blocks[part];
  const base = footprint(block).map(([u, v]) => project(plan, u, v));
  const xs = base.map(([x]) => x);
  const ys = base.map(([, y]) => y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys) - block.height, Math.max(...ys)];
  return { left, top, width: right - left, height: bottom - top };
}
