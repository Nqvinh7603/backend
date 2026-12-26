import { petSvg } from "../art";
import type { PetId, Stage } from "../garden";
import type { Pose } from "./actor";
import { clamp } from "./math";

// Hình của con vật trong trang: SVG chia bộ phận (data-p), bóng dưới chân, bong bóng lời nói. Máy chạy (engine.ts) quyết con vật
// đang ở đâu, làm gì; rig chỉ đặt transform cho từng bộ phận.
export type Motion = {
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
  blink: boolean;
  shadow: { y: number; height: number };
  // Giây, cho các cử động lặp (thở, vẫy đuôi).
  time: number;
};

const WIDTH: Record<Stage, number> = { egg: 78, baby: 100, adult: 132 };
const LEG_PHASE = [0, Math.PI, Math.PI, 0];
let count = 0;

export class Rig {
  readonly box = document.createElement("div");
  private readonly shadow = document.createElement("div");
  private readonly bubble = document.createElement("div");
  private parts: Partial<Record<Pose, Map<string, SVGElement[]>>> = {};
  private roots: Partial<Record<Pose, Element>> = {};
  private arcs = new Map<SVGElement, [number, number]>();
  private bubbleTimer = 0;
  private stage: Stage = "egg";
  pose: Pose = "front";
  width = 100;
  isShut = false;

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
    this.stage = stage;
    this.width = Math.round(WIDTH[stage] * (innerWidth < 640 ? 0.85 : 1));
    this.box.style.width = `${this.width}px`;
    this.shadow.style.width = `${Math.round(this.width * 0.36)}px`;
    // SVG tĩnh của mình (features/pet/art), không có dữ liệu người dùng.
    this.box.innerHTML = petSvg(id, stage, `pet${++count}`, { withSide: true });
    this.parts = {};
    this.roots = {};
    this.arcs.clear();
    for (const pose of ["front", "side"] as const) {
      const root = this.box.querySelector(`[data-p=${pose}]`);
      if (!root) continue;
      const parts = new Map<string, SVGElement[]>();
      root.querySelectorAll<SVGElement>("[data-p]").forEach((node) => parts.set(node.dataset.p!, [...(parts.get(node.dataset.p!) ?? []), node]));
      this.parts[pose] = parts;
      this.roots[pose] = root;
      parts.get("arc")?.forEach((node) => {
        const [x, y] = (node.getAttribute("d")!.match(/[\d.]+/g) ?? []).map(Number);
        this.arcs.set(node, [x, y]);
      });
    }
    this.isShut = false;
    this.setPose("front");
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
    const flip = m.pose === "side" ? m.dir : 1;
    const breath = m.pose === "front" && (m.state === "idle" || m.state === "sleep") ? Math.sin(m.time * (m.state === "sleep" ? 1.6 : 2.8)) * 0.014 : 0;
    const step = m.pose === "side" && m.stride > 0 ? Math.abs(Math.sin(m.phase)) * (m.stride > 25 ? 5 : 2) : 0;
    this.box.style.transform =
      `translate3d(${m.x - this.width / 2}px, ${m.y - 184 * unit - m.hop - step}px, 0) rotate(${m.turn}deg) ` +
      `scale(${flip * (m.zoom / m.squash) * (1 - breath)}, ${m.squash * m.zoom * (1 + breath)})`;
    this.box.style.transformOrigin = m.pivot;
    const height = m.shadow.height;
    this.shadow.style.transform = `translate3d(${m.x - this.width * 0.18}px, ${m.shadow.y - 4}px, 0) scale(${clamp(1 - height / 420, 0.2, 1)})`;
    this.shadow.style.opacity = String(clamp(0.16 - height / 2200, 0, 0.16));
    const above = `translate3d(${clamp(m.x, 84, innerWidth - 84)}px, ${Math.max(100, m.y - this.width * 0.76 - m.hop)}px, 0) translate(-50%, -100%)`;
    this.bubble.style.transform = above;
    if (this.menu) this.menu.style.transform = above;
    const parts = this.parts[m.pose];
    if (parts && this.stage !== "egg") this.move(parts, m, flip);
  }

  private move(parts: Map<string, SVGElement[]>, m: Motion, flip: number) {
    const { time: T, stride } = m;
    const each = (name: string, act: (node: SVGElement) => void) => parts.get(name)?.forEach(act);
    const turn = (node: SVGElement, degrees: number, before = "") => node.setAttribute("transform", `${before}rotate(${degrees.toFixed(2)} ${node.dataset.o})`);

    each("snake", (node) => node.setAttribute("d", snakePath(m)));
    each("leg", (node) => {
      const index = Number(node.dataset.i);
      const phase = m.phase + (LEG_PHASE[index] ?? 0);
      const swing = stride > 0 ? Math.sin(phase) * stride : stride * (index % 2 ? -0.6 : 0.9) * (index > 1 ? -1 : 1);
      const lift = stride > 0 ? Math.max(0, Math.cos(phase)) * 7 : 0;
      node.setAttribute("transform", `translate(0 ${-lift}) rotate(${-swing} ${node.dataset.x} ${node.dataset.y})`);
      node.style.opacity = m.isHidden ? "0" : "1";
    });
    const wag = Math.sin(T * (m.state === "happy" ? 15 : stride ? 9 : 2.4) + 1) * (stride ? 9 : 5);
    each("tail", (node) => turn(node, wag, m.tail > 1 ? `translate(100 160) scale(${m.tail}) translate(-100 -160) ` : ""));
    each("tuft", (node) => node.setAttribute("transform", `rotate(${(Math.sin(T * 3.2) * 4 - (m.pose === "side" ? clamp(m.speed / 30, 0, 12) : 0)).toFixed(2)} 100 44)`));
    each("whisk", (node) => node.setAttribute("transform", `rotate(${(Math.sin(T * 1.9) * 3).toFixed(2)} 100 108)`));
    const flap = m.isFlying ? Math.sin(T * 17) * 46 + 18 : m.isAirborne ? Math.sin(T * 26) * 34 + 16 : stride ? Math.sin(m.phase) * 5 : 0;
    each("wing", (node) => turn(node, flap));
    each("wingB", (node) => {
      turn(node, flap * 0.8 - 12);
      node.style.opacity = m.isFlying || m.isAirborne ? "1" : "0";
    });
    each("face", (node) => node.setAttribute("transform", `translate(${(m.face[0] * flip).toFixed(2)} ${m.face[1].toFixed(2)})`));
    each("head", (node) => {
      turn(node, headTilt(m), m.isHidden ? "translate(-70 34) " : m.state === "sleep" ? "translate(0 6) " : "");
      node.style.opacity = m.isHidden ? "0" : "1";
    });
    each("lids", (node) => (node.style.transform = `scaleY(${m.blink && !this.isShut ? 0.1 : 1})`));
  }

  remove() {
    window.clearTimeout(this.bubbleTimer);
    this.box.remove();
    this.shadow.remove();
    this.bubble.remove();
    this.layer.replaceChildren();
  }
}

function headTilt(m: Motion) {
  if (m.state === "sleep") return 5 + Math.sin(m.time * 1.6) * 2;
  if (m.state === "eat") return Math.sin(m.time * 11) * 7 + 6;
  if (m.pose === "side" && m.stride > 0) return Math.sin(m.phase * 2) * 3;
  return Math.sin(m.time * 1.3) * 2.5;
}

// Thân rắn khi đi ngang: một đường sóng chạy từ đuôi tới cổ.
function snakePath(m: Motion) {
  const height = m.stride ? 6 + Math.min(4, Math.abs(m.stride) * 0.1) : 3;
  const shift = m.stride ? m.phase * 1.6 : m.time * 2;
  let path = "";
  for (let i = 0; i <= 14; i++) {
    const f = i / 14;
    path += `${i ? "L" : "M"}${(30 + f * 120).toFixed(1)} ${(168 - (1 - f * 0.2) * height * (1 + Math.sin(f * 11 - shift))).toFixed(1)}`;
  }
  return `${path}Q174 164 172 128`;
}
