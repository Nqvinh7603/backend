import { PARTS, type PartId } from "@/features/system-map/topology";
import type { Locale } from "@/lib/i18n";
import { ringOf, shapesOf, type Shape } from "./draw";
import { byDepth, routesOf, type Plan, type Point, type Route } from "./plan";
import { errorRate, levelOf, START, step, type Alive, type Sim } from "./sim";
import { backlogText, latencyText, metricOf, percentText } from "./words";

// Vòng chạy của sân khấu: mô phỏng, gói tin và vẽ canvas. Không đụng React; chữ số ghi thẳng vào phần tử có data-live, mỗi giây
// tám lần. Vòng dừng hẳn khi `stop()` (ra khỏi tầm nhìn, tab ẩn, hết một vòng kịch bản, người xem bấm tạm dừng).
type Packet = { route: Route; from: PartId; to: PartId; at: number; order: boolean };
type Faller = { x: number; y: number; vx: number; vy: number; age: number };
type Options = { root: HTMLElement; canvas: HTMLCanvasElement; chart: HTMLCanvasElement | null; plan: Plan; locale: Locale; alive: Alive; onScriptTime: (seconds: number) => void };

const READ_RATE = { wide: 26, tall: 17 };
const ORDER_RATE = { wide: 4, tall: 3 };
const SPEED = { wide: 270, tall: 190 };
const FALL_SECONDS = 0.95;
const RING_SECONDS = 0.7;
const HISTORY = 96;
const MAX_PIXELS = 3_600_000;

export function createEngine({ root, canvas, chart, plan, locale, alive: firstAlive, onScriptTime }: Options) {
  const context = canvas.getContext("2d");
  const chartContext = chart?.getContext("2d") ?? null;
  const routes = routesOf(plan);
  const order = byDepth(plan);
  let alive = firstAlive;
  let hovered: PartId | null = null;
  let sim: Sim = START;
  let packets: Packet[] = [];
  let fallers: Faller[] = [];
  let rings: { part: PartId; isDead: boolean; age: number }[] = [];
  const rise = Object.fromEntries(PARTS.map((part) => [part, alive[part] ? 1 : 0])) as Record<PartId, number>;
  const lift = Object.fromEntries(PARTS.map((part) => [part, 0])) as Record<PartId, number>;
  const history: number[] = Array.from({ length: HISTORY }, () => START.p95);
  const due = { read: 0, order: 0, work: 0, text: 0, chart: 0 };
  let turn = 0;
  let clock = 0;
  let frame = 0;
  let last = 0;
  let scale = 1;
  let isRunning = false;
  let isWarm = false;

  // Màu gói tin và đồ thị theo nền sáng / tối: đọc biến ở stage.css, đọc lại lúc người xem đổi nền (kể cả khi mô hình đang nghỉ).
  let tones = { read: "", order: "", bad: "", warn: "" };
  const readTones = () => {
    const css = getComputedStyle(root);
    tones = { read: css.getPropertyValue("--st-read"), order: css.getPropertyValue("--st-order"), bad: css.getPropertyValue("--st-bad"), warn: css.getPropertyValue("--st-warn") };
  };
  readTones();

  const live = new Map([...root.querySelectorAll<HTMLElement>("[data-live]")].map((element) => [element, element.dataset.live!]));

  function resize() {
    const width = canvas.clientWidth;
    if (!width) return;
    const height = (width * plan.h) / plan.w;
    const density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (width * height)));
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    scale = canvas.width / plan.w;
    if (chart) {
      chart.width = Math.round(chart.clientWidth * density);
      chart.height = Math.round(chart.clientHeight * density);
    }
    paint();
  }

  const send = (from: PartId, to: PartId, isOrder: boolean) => {
    const route = routes.get(`${from}>${to}`);
    if (route) packets.push({ route, from, to, at: 0, order: isOrder });
  };

  function fall({ x, y }: { x: number; y: number }) {
    if (fallers.length > 60) return;
    // Hướng bật xoay vòng theo lượt, không cần số ngẫu nhiên.
    turn++;
    fallers.push({ x, y: y - 6, vx: ((turn % 7) - 3) * 26, vy: -130 - (turn % 4) * 24, age: 0 });
  }

  // Tới một khối: đi tiếp, dừng ở đó, đổi đường, hoặc rơi.
  function arrive(packet: Packet) {
    const { to } = packet;
    const [x, y] = packet.route.points[packet.route.points.length - 1];
    turn++;
    if (to === "redis" && !alive.redis) return alive.db ? send("redis", "db", false) : fall({ x, y });
    if (!alive[to]) return fall({ x, y });
    if (to === "lb") {
      const boxes = (["api1", "api2"] as const).filter((part) => alive[part]);
      return boxes.length ? send("lb", boxes[turn % boxes.length], packet.order) : fall({ x, y });
    }
    if (to === "api1" || to === "api2") return packet.order ? send(to, "kafka", true) : send(to, alive.redis && turn % 14 !== 0 ? "redis" : "db", false);
    if (to === "db" && sim.readErrors > 200 && turn % 5 < 3) fall({ x, y: y - plan.blocks.db.height });
  }

  const pointOn = (route: Route, at: number): Point => {
    let start = 0;
    for (let index = 0; index < route.ends.length; index++) {
      const end = route.ends[index];
      if (at <= end || index === route.ends.length - 1) {
        const [x1, y1] = route.points[index];
        const [x2, y2] = route.points[index + 1];
        const t = Math.min(1, (at - start) / (end - start || 1));
        return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
      }
      start = end;
    }
    return route.points[0];
  };

  function advance(dt: number) {
    clock += dt;
    sim = step(sim, alive, dt);
    for (const part of PARTS) {
      rise[part] += ((alive[part] ? 1 : 0) - rise[part]) * (1 - Math.exp(-dt / (alive[part] ? 0.13 : 0.09)));
      lift[part] += ((hovered === part ? 8 : 0) - lift[part]) * (1 - Math.exp(-dt / 0.06));
    }
    if (alive.client) {
      for (due.read += dt * READ_RATE[plan.id]; due.read >= 1; due.read--) send("client", "lb", false);
      for (due.order += dt * ORDER_RATE[plan.id]; due.order >= 1; due.order--) send("client", "lb", true);
    }
    if (alive.worker && alive.kafka) for (due.work += dt * (sim.backlog > 100 ? 12 : alive.client ? ORDER_RATE[plan.id] : 0); due.work >= 1; due.work--) send("kafka", "worker", true);
    const moved = packets;
    packets = [];
    for (const packet of moved) {
      packet.at += SPEED[plan.id] * dt;
      if (packet.at < packet.route.length) packets.push(packet);
      else arrive(packet);
    }
    fallers = fallers.filter((faller) => {
      faller.age += dt;
      faller.vy += 520 * dt;
      faller.x += faller.vx * dt;
      faller.y += faller.vy * dt;
      return faller.age < FALL_SECONDS;
    });
    rings = rings.filter((ring) => (ring.age += dt) < RING_SECONDS);
    if ((due.chart += dt) > 0.1) {
      due.chart = 0;
      history.push(sim.p95);
      history.shift();
      paintChart();
    }
    if ((due.text += dt) > 0.12) {
      due.text = 0;
      write();
    }
    if (isWarm) onScriptTime(dt);
  }

  function write() {
    const errors = errorRate(sim, alive);
    const tone = { p95: sim.p95 > 1_000 ? "bad" : sim.p95 > 120 ? "warn" : "", errors: errors > 0.005 ? "bad" : "", backlog: sim.backlog > 200 ? "warn" : "" };
    for (const [element, key] of live) {
      const text = key === "p95" ? latencyText(sim, locale) : key === "errors" ? percentText(errors) : key === "backlog" ? backlogText(sim, locale) : metricOf(key as PartId, sim, alive, locale);
      if (element.textContent !== text) element.textContent = text;
      if (key in tone) {
        const value = tone[key as keyof typeof tone];
        if (element.dataset.tone !== value) element.dataset.tone = value;
      }
    }
  }

  function trace(points: readonly Point[]) {
    context!.beginPath();
    points.forEach(([x, y], index) => (index ? context!.lineTo(x, y) : context!.moveTo(x, y)));
    context!.closePath();
  }

  function draw(shape: Shape) {
    trace(shape.points);
    if (shape.fill) {
      context!.fillStyle = shape.fill;
      context!.fill();
    }
    if (shape.stroke) {
      context!.strokeStyle = shape.stroke;
      context!.lineWidth = 1;
      if (shape.dash) context!.setLineDash([4, 4]);
      context!.stroke();
      if (shape.dash) context!.setLineDash([]);
    }
  }

  function paint() {
    if (!context) return;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, plan.w, plan.h);
    const size = plan.id === "wide" ? 4.6 : 3.4;
    for (const isOrder of [false, true]) {
      const color = isOrder ? tones.order : tones.read;
      const spots = packets.filter((packet) => packet.order === isOrder).map((packet) => [pointOn(packet.route, packet.at), pointOn(packet.route, Math.max(0, packet.at - 22))] as const);
      context.strokeStyle = color;
      context.globalAlpha = 0.4;
      context.lineWidth = 2;
      context.beginPath();
      for (const [head, tail] of spots) {
        context.moveTo(tail[0], tail[1]);
        context.lineTo(head[0], head[1]);
      }
      context.stroke();
      context.globalAlpha = 1;
      context.fillStyle = color;
      for (const [[x, y]] of spots) context.fillRect(x - size, y - size, size * 2, size * 2);
    }
    for (const { part, isDead, age } of rings) {
      const t = 1 - (1 - age / RING_SECONDS) ** 3;
      trace(ringOf(plan, part, t));
      context.globalAlpha = 1 - t;
      context.strokeStyle = isDead ? tones.bad : tones.read;
      context.lineWidth = 2.5;
      context.stroke();
      context.globalAlpha = 1;
    }
    const errors = errorRate(sim, alive);
    for (const part of order) {
      const level = part === "client" ? errors : levelOf(part, sim);
      const shake = part !== "client" && alive[part] && level > 0.96 ? Math.sin(clock * 46) * 1.3 : 0;
      for (const shape of shapesOf(plan, part, { rise: rise[part], level, lift: lift[part], shake, time: part === "worker" && level > 0.5 ? clock * 2 : clock })) draw(shape);
    }
    context.fillStyle = tones.bad;
    for (const { x, y, age } of fallers) {
      context.globalAlpha = 1 - age / FALL_SECONDS;
      context.fillRect(x - size, y - size, size * 2, size * 2);
    }
    context.globalAlpha = 1;
  }

  // Đồ thị p95 mười giây gần nhất. Thang căn bậc hai để nhịp 42 ms vẫn thấy được cạnh 2,4 giây.
  function paintChart() {
    if (!chart || !chartContext) return;
    const { width, height } = chart;
    const y = (value: number) => height - 3 - Math.sqrt(Math.min(1, value / 2_600)) * (height - 8);
    chartContext.clearRect(0, 0, width, height);
    chartContext.beginPath();
    history.forEach((value, index) => (index ? chartContext.lineTo((index / (HISTORY - 1)) * width, y(value)) : chartContext.moveTo(0, y(value))));
    const tone = sim.p95 > 1_000 ? tones.bad : sim.p95 > 120 ? tones.warn : tones.read;
    chartContext.strokeStyle = tone;
    chartContext.lineWidth = Math.max(2, height / 30);
    chartContext.lineJoin = "round";
    chartContext.stroke();
    chartContext.lineTo(width, height);
    chartContext.lineTo(0, height);
    chartContext.globalAlpha = 0.12;
    chartContext.fillStyle = tone;
    chartContext.fill();
    chartContext.globalAlpha = 1;
  }

  function loop(now: number) {
    if (!isRunning) return;
    frame = requestAnimationFrame(loop);
    const passed = now - last;
    // Màn 120 Hz: vẽ 60 lần mỗi giây là đủ.
    if (passed < 12) return;
    last = now;
    advance(Math.min(passed / 1_000, 0.05));
    paint();
  }

  // Khởi động với gói tin đã rải đều trên đường, không phải một sân khấu trống.
  for (let time = 0; time < 5; time += 0.04) advance(0.04);
  isWarm = true;

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const themed = new MutationObserver(() => {
    readTones();
    paint();
    paintChart();
  });
  themed.observe(document.documentElement, { attributeFilter: ["class"] });
  resize();

  return {
    start() {
      if (isRunning) return;
      isRunning = true;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    },
    stop() {
      isRunning = false;
      cancelAnimationFrame(frame);
    },
    setAlive(next: Alive) {
      for (const part of PARTS) if (next[part] !== alive[part]) rings.push({ part, isDead: !next[part], age: 0 });
      alive = next;
    },
    hover(part: PartId | null) {
      hovered = part;
    },
    destroy() {
      this.stop();
      observer.disconnect();
      themed.disconnect();
    },
  };
}
export type Engine = ReturnType<typeof createEngine>;
