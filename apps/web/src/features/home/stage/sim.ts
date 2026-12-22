import { PARTS, type PartId } from "@/features/system-map/topology";

// Mô hình nhỏ của sân khấu trang chủ: khối nào còn sống thì tải đi đường đó. Số gốc lấy từ câu phỏng vấn miễn phí (10.000 lượt đọc
// mỗi giây, Redis trúng 99%, worker dừng thì mỗi giây thêm 2.000 đơn chờ); sức chịu của PostgreSQL và máy API là số của mô phỏng,
// và sân khấu ghi rõ mình là mô phỏng. Hàm thuần, không đọc giờ hay số ngẫu nhiên, nên test được.
export type Alive = Record<PartId, boolean>;
export const ALL_ALIVE = Object.fromEntries(PARTS.map((part) => [part, true])) as Alive;
export const without = (...parts: PartId[]): Alive => ({ ...ALL_ALIVE, ...Object.fromEntries(parts.map((part) => [part, false])) });

const READS = 10_000;
const ORDERS = 2_000;
const HIT_RATE = 0.99;
const API_LIMIT = 10_500;
const DB_LIMIT = 4_000;
const WORKER_LIMIT = 8_000;
const MAX_BACKLOG = 50_000;

export type Sim = {
  reads: number;
  api1: number;
  api2: number;
  hits: number;
  dbReads: number;
  // Hàng chờ của PostgreSQL, 0 đến 1. Đầy rồi mới bắt đầu lỗi, nên có một nhịp "đang đầy dần" trước khi hỏng.
  pool: number;
  backlog: number;
  readErrors: number;
  orderErrors: number;
  p95: number;
};

// Lưu lượng lúc ổn định của một cách sống chết. Chưa tính hàng chờ.
export function flowOf(alive: Alive) {
  const reads = alive.client ? READS : 0;
  const boxes = Number(alive.api1) + Number(alive.api2);
  const reach = alive.lb && boxes > 0 ? reads : 0;
  const each = boxes ? reach / boxes : 0;
  const hits = alive.redis ? reach * HIT_RATE : 0;
  const dbReads = reach - hits;
  const orders = alive.client ? ORDERS : 0;
  const ordersReach = alive.lb && boxes > 0 ? orders : 0;
  return { reads, reach, api1: alive.api1 ? each : 0, api2: alive.api2 ? each : 0, hits, dbReads, orders, ordersIn: alive.kafka ? ordersReach : 0 };
}

export const START: Sim = { reads: READS, api1: READS / 2, api2: READS / 2, hits: READS * HIT_RATE, dbReads: READS * (1 - HIT_RATE), pool: 0.03, backlog: 0, readErrors: 0, orderErrors: 0, p95: 42 };

const toward = (value: number, target: number, seconds: number, dt: number) => value + (target - value) * (1 - Math.exp(-dt / seconds));

export function step(sim: Sim, alive: Alive, dt: number): Sim {
  const flow = flowOf(alive);
  const load = flow.dbReads / DB_LIMIT;
  const isOver = alive.db && load > 1;
  const pool = !alive.db ? 0 : isOver ? Math.min(1, sim.pool + (load - 1) * 0.27 * dt) : toward(sim.pool, load, 0.7, dt);
  const dbServed = !alive.db ? 0 : isOver && pool >= 0.96 ? DB_LIMIT : flow.dbReads;
  const lost = flow.reads - flow.hits - dbServed;
  const busiest = Math.max(flow.api1, flow.api2) / API_LIMIT;
  // Độ trễ của request còn trả lời được: gốc 42 ms, máy API gần đầy thêm một ít, hàng chờ PostgreSQL đầy thì tăng vọt.
  const p95 = flow.reads === 0 ? 0 : 42 + Math.max(0, busiest - 0.6) * 420 + (isOver || sim.pool > 0.2 ? 2_400 * pool ** 3 : 0);
  const drain = alive.worker && alive.kafka ? WORKER_LIMIT : 0;
  return {
    reads: toward(sim.reads, flow.reads, 0.25, dt),
    api1: toward(sim.api1, flow.api1, 0.35, dt),
    api2: toward(sim.api2, flow.api2, 0.35, dt),
    hits: toward(sim.hits, flow.hits, 0.25, dt),
    dbReads: toward(sim.dbReads, flow.dbReads, 0.5, dt),
    pool,
    backlog: Math.min(MAX_BACKLOG, Math.max(0, sim.backlog + (flow.ordersIn - drain) * dt)),
    readErrors: toward(sim.readErrors, Math.max(0, lost), 0.5, dt),
    orderErrors: toward(sim.orderErrors, flow.orders - flow.ordersIn, 0.4, dt),
    p95: toward(sim.p95, p95, 0.25, dt),
  };
}

// Trạng thái sau khi đã lắng xuống: bản đứng yên (giảm chuyển động, không JavaScript).
export function settled(alive: Alive, seconds = 8): Sim {
  let sim = START;
  for (let time = 0; time < seconds; time += 0.05) sim = step(sim, alive, 0.05);
  return sim;
}

export const errorRate = (sim: Sim, alive: Alive) => {
  const all = alive.client ? READS + ORDERS : 0;
  return all ? Math.min(1, (sim.readErrors + sim.orderErrors) / all) : 0;
};

// Mức đầy của từng khối, 0 đến 1: chiều cao phần tô trên khối.
export function levelOf(part: PartId, sim: Sim): number {
  if (part === "client") return 0;
  if (part === "lb") return (sim.api1 + sim.api2) / 28_000;
  if (part === "api1" || part === "api2") return Math.min(1, sim[part] / API_LIMIT);
  if (part === "redis") return (sim.hits / READS) * 0.4;
  if (part === "db") return Math.max(sim.pool, 0.03);
  if (part === "kafka") return Math.min(1, 0.05 + sim.backlog / 20_000);
  if (part === "worker") return sim.backlog > 100 ? 0.9 : 0.25;
  return 0.12;
}
