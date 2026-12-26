import { PET_ART, petSvg } from "../art";
import { snakeShape, tailShape, type Tail } from "../art/tail";
import type { PetId, Stage } from "../garden";
import type { Pose } from "./actor";
import type { Gesture } from "./idle";
import { clamp } from "./math";

// Hình của con vật trong trang: SVG chia bộ phận (data-p), bóng dưới chân, bong bóng lời nói. Máy chạy (engine.ts) quyết con vật
// đang ở đâu, làm gì; rig đặt tư thế cho từng bộ phận. Đầu, tai, tay, đuôi đi sau thân một nhịp nhờ lò xo nên không bị cứng.
// Chỉ đổi transform, opacity và đường vẽ (d) của đuôi, thân rắn.
export type Motion = {
  // Giây từ khung hình trước; 0 = đặt thẳng vào tư thế, không chuyển động.
  dt: number;
  x: number;
  y: number;
  width: number;
  pose: Pose;
  dir: number;
  state: string;
  hop: number;
  squash: number;
  zoom: number;
  turn: number;
  pivot: string;
  // Biên độ chân (> 0 đang bước, < 0 đang ở trên không) và pha bước.
  stride: number;
  phase: number;
  tail: number;
  isHidden: boolean;
  isAirborne: boolean;
  isFlying: boolean;
  speed: number;
  face: [number, number];
  gesture: Gesture | null;
  // Mắt mở tới đâu (1 = mở hết), và quả trứng nghiêng bao nhiêu độ.
  lid: number;
  wobble: number;
  shadow: { y: number; height: number };
  // Giây, cho các cử động lặp (thở, vẫy đuôi).
  time: number;
};

const WIDTH: Record<Stage, number> = { newborn: 112, baby: 104, adult: 132 };
// Bước thường: chân chéo đi cùng nhau. Phi: hai chân sau rồi hai chân trước.
const TROT = [0, Math.PI, Math.PI, 0];
const GALLOP = [0, 0.7, 2.9, 3.6];
// Quay người thì thân bẹp tới mức này rồi mở ra phía kia.
const THIN = 0.24;
let count = 0;

// Lò xo: đuổi theo đích, có trớn.
class Spring {
  at = 0;
  speed = 0;
  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}
  step(target: number, dt: number) {
    if (dt === 0) {
      this.at = target;
      this.speed = 0;
      return;
    }
    this.speed += ((target - this.at) * this.stiffness - this.speed * this.damping) * dt;
    this.at += this.speed * dt;
  }
}

type Anchor = { x: number; y: number; scale: number };
type Parts = Map<string, SVGElement[]>;

export class Rig {
  readonly box = document.createElement("div");
  private readonly shadow = document.createElement("div");
  private readonly bubble = document.createElement("div");
  private parts: Partial<Record<Pose, Parts>> = {};
  private roots: Partial<Record<Pose, Element>> = {};
  private necks: Partial<Record<Pose, Anchor>> = {};
  private arcs = new Map<SVGElement, [number, number]>();
  private egg: SVGElement | null = null;
  private tail: Tail | undefined;
  private bubbleTimer = 0;
  // Hướng thân đang quay tới: -1 trái, 0 nhìn thẳng, 1 phải.
  private facing = 0;
  private readonly headLag = new Spring(480, 15);
  private readonly earLag = new Spring(300, 11);
  private readonly arms = [new Spring(260, 22), new Spring(260, 22)];
  private sway = { time: 0, swing: 4, stretch: 0 };
  private last = { y: 0, speed: 0 };
  pose: Pose = "front";
  width = 100;
  isShut = false;
  private isHappy = false;

  constructor(
    private readonly layer: HTMLElement,
    private readonly menu: HTMLElement | null,
  ) {
    this.box.className = "pet-box";
    this.shadow.className = "pet-shadow";
    this.bubble.className = "pet-bubble";
    layer.append(this.shadow, this.box, this.bubble);
  }

  draw(id: PetId, stage: Stage) {
    this.width = Math.round(WIDTH[stage] * (innerWidth < 640 ? 0.85 : 1));
    this.box.style.width = `${this.width}px`;
    this.shadow.style.width = `${Math.round(this.width * 0.4)}px`;
    // SVG tĩnh của mình (features/pet/art), không có dữ liệu người dùng.
    this.box.innerHTML = petSvg(id, stage, `pet${++count}`, { withSide: true });
    this.tail = PET_ART[id].tail;
    this.egg = this.box.querySelector("[data-p=egg]");
    this.parts = {};
    this.roots = {};
    this.necks = {};
    this.arcs.clear();
    for (const pose of ["front", "side"] as const) {
      const root = this.box.querySelector(`[data-p=${pose}]`);
      if (!root) continue;
      const parts: Parts = new Map();
      root.querySelectorAll<SVGElement>("[data-p]").forEach((node) => parts.set(node.dataset.p!, [...(parts.get(node.dataset.p!) ?? []), node]));
      this.parts[pose] = parts;
      this.roots[pose] = root;
      const [x, y, scale] = (parts.get("neck")?.[0].dataset.c ?? "").split(" ").map(Number);
      if (scale) this.necks[pose] = { x, y, scale };
      parts.get("arc")?.forEach((node) => {
        const [arcX, arcY] = (node.getAttribute("d")!.match(/[\d.]+/g) ?? []).map(Number);
        this.arcs.set(node, [arcX, arcY]);
      });
    }
    this.last = { y: Number.NaN, speed: 0 };
    this.facing = 0;
    this.setPose("front");
    this.eyes(stage === "newborn");
  }

  setPose(pose: Pose) {
    this.pose = pose;
    for (const [name, root] of Object.entries(this.roots)) root?.setAttribute("display", name === pose ? "inline" : "none");
  }

  show(part: string, visible: boolean) {
    for (const parts of Object.values(this.parts)) parts?.get(part)?.forEach((node) => node.setAttribute("display", visible ? "inline" : "none"));
  }

  eyes(shut: boolean, happy = false) {
    this.isShut = shut;
    this.isHappy = shut && happy;
    this.show("open", !shut);
    this.show("shut", shut);
    if (shut) for (const [node, [x, y]] of this.arcs) node.setAttribute("d", happy ? `M${x} ${y + 2}q8 -10 16 0` : `M${x} ${y}q8 7 16 0`);
  }

  yum(open: boolean) {
    this.show("yum", open);
    this.show("smile", !open);
  }

  // Vỏ trứng nứt dần: 0 = lành, 1 = nứt hết.
  crack(share: number) {
    const line = this.box.querySelector<SVGElement>("[data-p=crack]");
    line?.setAttribute("display", share > 0 ? "inline" : "none");
    line?.setAttribute("stroke-dashoffset", String(100 - 100 * clamp(share, 0, 1)));
  }

  talk(text: string, ms = 1700) {
    this.bubble.textContent = text;
    this.bubble.dataset.on = "";
    window.clearTimeout(this.bubbleTimer);
    this.bubbleTimer = window.setTimeout(() => delete this.bubble.dataset.on, ms);
  }

  place(m: Motion) {
    const unit = this.width / 240;
    this.follow(m);
    const flip = m.pose === "side" ? (Math.abs(this.facing) < THIN ? THIN * m.dir : this.facing) : 1;
    const isResting = m.pose === "front" && ["idle", "sleep", "fidget"].includes(m.state);
    const breath = isResting ? Math.sin(m.time * (m.state === "sleep" ? 1.6 : 2.6)) * 0.012 : 0;
    const isRunning = m.stride > 25;
    const isStepping = m.pose === "side" && m.stride > 0;
    // Mỗi bước thân nhún một lần: xuống thì bẹp, lên thì vươn.
    const beat = isStepping ? Math.abs(Math.sin(m.phase)) : 0;
    const step = beat * (isRunning ? 7 : 2.5);
    const squash = m.squash * (isStepping ? 1 + (beat - 0.5) * (isRunning ? 0.07 : 0.03) : 1);
    const rock = isStepping && isRunning ? Math.sin(m.phase * 2 + 0.6) * 3 : 0;
    this.box.style.transform =
      `translate3d(${m.x - this.width / 2}px, ${m.y - 184 * unit - m.hop - step}px, 0) rotate(${m.turn + rock}deg) ` +
      `scale(${flip * (m.zoom / squash) * (1 - breath)}, ${squash * m.zoom * (1 + breath)})`;
    this.box.style.transformOrigin = m.pivot;
    const height = m.shadow.height + step;
    this.shadow.style.transform = `translate3d(${m.x - this.width * 0.2}px, ${m.shadow.y - 4}px, 0) scale(${clamp(1 - height / 420, 0.2, 1)})`;
    this.shadow.style.opacity = String(clamp(0.16 - height / 2200, 0, 0.16));
    const above = `translate3d(${clamp(m.x, 84, innerWidth - 84)}px, ${Math.max(100, m.y - this.width * 0.76 - m.hop)}px, 0) translate(-50%, -100%)`;
    this.bubble.style.transform = above;
    if (this.menu) this.menu.style.transform = above;
    this.egg?.setAttribute("transform", `rotate(${m.wobble.toFixed(2)} ${this.egg.dataset.o})`);
    const parts = this.parts[m.pose];
    if (parts) this.move(parts, m, flip, breath);
  }

  // Các phần đi sau thân: tính một lần mỗi khung hình.
  private follow(m: Motion) {
    const { dt } = m;
    const target = m.pose === "side" ? m.dir : 0;
    const ease = (from: number, to: number, rate: number) => (dt === 0 ? to : from + (to - from) * Math.min(1, dt * rate));
    this.facing = ease(this.facing, target, 13);
    if (Math.abs(target - this.facing) < 0.01) this.facing = target;

    // Thân đổi tốc độ đột ngột (bật lên, chạm đất) thì đầu còn trớn theo hướng cũ.
    const y = m.y - m.hop;
    const speed = dt === 0 || Number.isNaN(this.last.y) ? 0 : clamp((y - this.last.y) / dt, -900, 900);
    this.headLag.speed -= clamp(speed - this.last.speed, -600, 600) * 0.26;
    this.headLag.step(0, dt);
    this.headLag.at = clamp(this.headLag.at, -11, 11);
    this.last = { y, speed };

    const isRunning = m.pose === "side" && m.stride > 25;
    this.earLag.step(clamp(speed * 0.045, -26, 26) - (isRunning ? 14 : 0), dt);

    const raised = this.isHappy ? 122 + Math.sin(m.time * 15) * 15 : m.isAirborne ? 100 : clamp(m.hop * 1.6, 0, 104);
    this.arms.forEach((arm, index) => arm.step(m.pose === "front" ? (m.gesture ? (m.gesture.arms?.[index] ?? 0) : raised) : 0, dt));

    const mood = tailMood(m, this.isHappy);
    this.sway.time += dt * mood.pace;
    this.sway.swing = ease(this.sway.swing, mood.swing, 5);
    this.sway.stretch = ease(this.sway.stretch, mood.stretch, 6);
  }

  // Đầu giữ nguyên bề ngang khi thân bẹp lại lúc quay người, và trượt từ chỗ của dáng này sang chỗ của dáng kia.
  private neckMove(pose: Pose, flip: number) {
    const { front, side } = this.necks;
    if (!front || !side) return { x: 0, y: 0, width: 1, height: 1 };
    const here = pose === "front" ? front : side;
    const there = pose === "front" ? side : front;
    const away = pose === "front" ? Math.abs(this.facing) : 1 - Math.abs(flip);
    const size = (here.scale + (there.scale - here.scale) * away) / here.scale;
    return {
      x: pose === "front" ? ((side.x - 120) * this.facing) / here.scale : 0,
      y: ((there.y - here.y) * away) / here.scale,
      width: pose === "front" ? size : size / Math.abs(flip),
      height: size,
    };
  }

  private move(parts: Parts, m: Motion, flip: number, breath: number) {
    const { time: T, stride, gesture } = m;
    const each = (name: string, act: (node: SVGElement) => void) => parts.get(name)?.forEach(act);
    const turn = (node: SVGElement, degrees: number, before = "") => node.setAttribute("transform", `${before}rotate(${degrees.toFixed(2)} ${node.dataset.o})`);

    if (parts.has("snake")) {
      const height = stride ? 7 + Math.min(4, Math.abs(stride) * 0.1) : 4;
      const shape = snakeShape(height, stride ? m.phase * 1.6 : T * 2);
      each("snake", (node) => node.setAttribute("d", shape.body));
      each("snakeDots", (node) => node.setAttribute("d", shape.spine));
    }
    if (this.tail && parts.has("chain")) {
      const shape = tailShape(this.tail, m.pose, this.sway);
      each("chain", (node) => node.setAttribute("d", shape.body));
      each("chainMark", (node) => node.setAttribute("d", shape.marks[Number(node.dataset.i)]));
      each("chainEnd", (node) => node.setAttribute("transform", shape.end));
    }
    const isRunning = stride > 25;
    each("leg", (node) => {
      const index = Number(node.dataset.i);
      const phase = m.phase + ((isRunning ? GALLOP : TROT)[index] ?? 0);
      const swing = stride > 0 ? Math.sin(phase) * stride : stride * (index % 2 ? -0.6 : 0.9) * (index > 1 ? -1 : 1);
      const lift = stride > 0 ? Math.max(0, Math.cos(phase)) * (isRunning ? 10 : 7) : 0;
      node.setAttribute("transform", `translate(0 ${(-lift).toFixed(1)}) rotate(${(-swing).toFixed(1)} ${node.dataset.x} ${node.dataset.y})`);
      node.style.opacity = m.isHidden ? "0" : "1";
    });
    // Bàn chân gập lại khi nhấc lên, duỗi ra khi chạm đất.
    each("paw", (node) => {
      const phase = m.phase + ((isRunning ? GALLOP : TROT)[Number(node.dataset.i)] ?? 0);
      turn(node, stride > 0 ? Math.max(0, Math.cos(phase)) * 38 : stride < 0 ? 26 : 0);
    });
    const wag = Math.sin(this.sway.time) * this.sway.swing * 0.8;
    each("tail", (node) => turn(node, wag, m.tail > 1 ? `translate(100 160) scale(${m.tail}) translate(-100 -160) ` : ""));
    each("tuft", (node) => node.setAttribute("transform", `rotate(${(Math.sin(T * 3.2) * 3 - (m.pose === "side" ? clamp(m.speed / 30, 0, 12) : 0) + this.headLag.at * 0.9).toFixed(2)} 100 44)`));
    each("whisk", (node) => node.setAttribute("transform", `rotate(${(Math.sin(T * 1.9) * 3 + this.headLag.at * 0.4).toFixed(2)} 100 108)`));
    // Lưỡi rắn thè ra hai nhịp rồi rụt vào.
    const flick = T % 3.4 < 0.7 ? Math.abs(Math.sin((T % 3.4) * 9)) : 0;
    each("tongue", (node) => node.setAttribute("transform", `translate(0 ${(118 * (1 - flick)).toFixed(1)}) scale(1 ${flick.toFixed(2)})`));
    each("throat", (node) => (node.style.opacity = m.isHidden ? "0" : "1"));
    // Cứ vài giây một tai giật nhẹ.
    each("ear", (node) => {
      const index = Number(node.dataset.i);
      const at = (T + index * 2.1) % 5.3;
      const twitch = at < 0.36 ? Math.sin(at * 35) * 7 : 0;
      turn(node, this.earLag.at + twitch + (gesture?.ears?.[index] ?? 0) - (m.state === "sleep" ? 9 : 0));
    });
    each("arm", (node) => {
      const index = Number(node.dataset.i);
      const angle = this.arms[index].at;
      // Giơ tay thì cả vai nhấc lên và đưa ra ngoài, để bàn tay không khuất trước cái đầu to.
      const reach = clamp(angle / 120, 0, 1);
      turn(node, angle, `translate(${(-9 * reach).toFixed(1)} ${(-(gesture?.lift?.[index] ?? 0) - 9 * reach).toFixed(1)}) `);
    });
    const flap = m.isFlying ? Math.sin(T * 17) * 46 + 18 : m.isAirborne ? Math.sin(T * 26) * 34 + 16 : stride ? Math.sin(m.phase) * 5 : 0;
    each("wing", (node) => turn(node, flap));
    each("wingB", (node) => {
      turn(node, flap * 0.8 - 12);
      node.style.opacity = m.isFlying || m.isAirborne ? "1" : "0";
    });
    const [lookX, lookY] = gesture?.face ?? [0, 0];
    each("face", (node) => node.setAttribute("transform", `translate(${(m.face[0] * Math.sign(flip) + lookX).toFixed(2)} ${(m.face[1] + lookY).toFixed(2)})`));
    const neck = this.neckMove(m.pose, flip);
    const [headX, headY, headTurn] = gesture?.head ?? [0, 0, 0];
    each("head", (node) => {
      const x = neck.x + headX - (m.isHidden ? 70 : 0);
      const y = neck.y + headY + this.headLag.at + (m.isHidden ? 34 : m.state === "sleep" ? 6 : 0) - breath * 160;
      const scale = neck.width === 1 && neck.height === 1 ? "" : `translate(${(100 * (1 - neck.width)).toFixed(2)} ${(84 * (1 - neck.height)).toFixed(2)}) scale(${neck.width.toFixed(3)} ${neck.height.toFixed(3)}) `;
      turn(node, headTilt(m) + headTurn, `translate(${x.toFixed(2)} ${y.toFixed(2)}) ${scale}`);
      node.style.opacity = m.isHidden ? "0" : "1";
    });
    each("lids", (node) => (node.style.transform = `scaleY(${this.isShut ? 1 : Math.max(0.1, m.lid)})`));
  }

  remove() {
    window.clearTimeout(this.bubbleTimer);
    this.box.remove();
    this.shadow.remove();
    this.bubble.remove();
    this.layer.replaceChildren();
  }
}

// Đuôi theo tâm trạng: vui thì vẫy nhanh, chạy thì duỗi thẳng ra sau, ngủ thì gần như yên.
function tailMood(m: Motion, isHappy: boolean) {
  if (isHappy) return { pace: 15, swing: 15, stretch: 0.1 };
  if (m.state === "sleep") return { pace: 1.3, swing: 3, stretch: 0 };
  if (m.isAirborne || m.isFlying) return { pace: 8, swing: 9, stretch: m.pose === "side" ? 0.75 : 0.35 };
  if (m.stride > 25) return { pace: 11, swing: 10, stretch: 0.7 };
  if (m.stride > 0) return { pace: 6, swing: 13, stretch: 0.2 };
  return { pace: 2.6, swing: 9, stretch: 0 };
}

function headTilt(m: Motion) {
  if (m.state === "sleep") return 5 + Math.sin(m.time * 1.6) * 2;
  if (m.state === "eat") return Math.sin(m.time * 11) * 7 + 6;
  if (m.pose === "side" && m.stride > 0) return Math.sin(m.phase * 2 - 0.8) * 3.5;
  return Math.sin(m.time * 1.3) * 2.5;
}
