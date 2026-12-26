import { coin } from "../art/parts";
import { between, pickOne } from "./math";

// Hiệu ứng vặt (bụi, sao, tim, lông rơi…): mỗi cái là một phần tử tự xoá khi chạy xong, chỉ đổi transform và opacity.
export const SPRITE = {
  sword: `<svg viewBox="0 0 40 150"><path d="M15 44h10v84l-5 14-5-14z" fill="#c3d0de"/><path d="M20 44v98l-5-14V44z" fill="#94a6ba"/><path d="M7 36h26v8H7z" fill="#f0ca63"/>
    <path d="M16 12h8v24h-8z" fill="#5b3320"/><circle cx="20" cy="9" r="6" fill="#f0ca63"/></svg>`,
  cloud: `<svg viewBox="0 0 180 80"><path d="M34 70C14 70 6 58 11 46c4-9 14-12 23-8C38 18 60 10 78 20c12-16 42-15 52 3 15-8 34-1 37 14 10 2 14 13 8 22-4 8-12 11-22 11z" fill="#c9d9ec"/>
    <path d="M40 60q16-12 34 0M92 58q18-12 36 1" stroke="#9fb6d3" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`,
  heart: `<svg viewBox="0 0 20 18"><path d="M10 17C3 12 1 8 1 5.5 1 2.5 3.3 1 5.5 1 7.5 1 9 2 10 3.7 11 2 12.5 1 14.5 1 16.7 1 19 2.5 19 5.5 19 8 17 12 10 17z" fill="#ee6b7f"/></svg>`,
  coin: `<svg viewBox="0 0 24 24">${coin(12, 12, 11)}</svg>`,
  butterfly: `<svg viewBox="0 0 40 32"><g class="pet-flap"><path d="M20 16C12 0 0 2 2 12c1 6 8 8 18 6zM20 17C10 18 6 24 9 28c4 4 10-2 11-10z" fill="#5a8fe0"/>
    <path d="M20 16C28 0 40 2 38 12c-1 6-8 8-18 6zM20 17c10 1 14 7 11 11-4 4-10-2-11-10z" fill="#7fb0f2"/></g><path d="M20 9v17" stroke="#2b2f3a" stroke-width="3" stroke-linecap="round"/></svg>`,
  staff: `<svg viewBox="0 0 160 12"><rect y="2" width="160" height="8" rx="4" fill="#c33b2e"/><rect width="26" height="12" rx="4" fill="#f0c04f"/><rect x="134" width="26" height="12" rx="4" fill="#f0c04f"/></svg>`,
  disc: `<svg viewBox="0 0 44 16"><ellipse cx="22" cy="8" rx="22" ry="7" fill="#e0566a"/><ellipse cx="22" cy="6" rx="13" ry="3.5" fill="#f59aa5"/></svg>`,
};

const featherSvg = (color: string) =>
  `<svg viewBox="0 0 24 44"><path d="M12 42C4 28 5 12 12 2c7 10 8 26 0 40z" fill="${color}"/><path d="M12 42V12" stroke="#fff" stroke-width="1.6" opacity=".5"/><circle cx="12" cy="11" r="3.6" fill="#2f8f9d"/></svg>`;

const flowerSvg = (color: string) =>
  `<svg viewBox="0 0 30 44"><path d="M15 44V18" stroke="#4f9a4b" stroke-width="3" stroke-linecap="round"/><path d="M15 34c-8 0-11-4-12-8 7 0 11 3 12 8z" fill="#6bb45c"/>${[0, 72, 144, 216, 288]
    .map((angle) => `<circle cx="15" cy="6.5" r="5" fill="${color}" transform="rotate(${angle} 15 13)"/>`)
    .join("")}<circle cx="15" cy="13" r="4" fill="#f6c544"/></svg>`;

const starSvg = (color: string) =>
  `<svg viewBox="0 0 20 20"><path d="M10 1l2.6 5.7 6.2.7-4.6 4.2 1.3 6.1L10 14.6l-5.5 3.1 1.3-6.1L1.2 7.4l6.2-.7z" fill="${color}"/></svg>`;

const OUT = "cubic-bezier(0.2, 0.7, 0.2, 1)";

export class Effects {
  // isQuiet: người xem chọn giảm chuyển động, không vẽ gì.
  constructor(
    private readonly layer: HTMLElement,
    private readonly isQuiet: () => boolean,
  ) {}

  // Đặt một hình lên lớp của con vật; người gọi tự di chuyển và tự xoá.
  sprite(svg: string, x: number, y: number, width: number, className = "") {
    const node = document.createElement("i");
    node.className = `pet-bit ${className}`;
    node.innerHTML = svg;
    node.style.cssText = `left:${x}px;top:${y}px;width:${width}px`;
    this.layer.append(node);
    return node;
  }

  play(node: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
    node.animate(frames, { fill: "both", ...options }).onfinish = () => node.remove();
  }

  puff(x: number, y: number, color: string, count = 5, rise = 30) {
    if (this.isQuiet()) return;
    for (let i = 0; i < count; i++) {
      const size = between(4, 9);
      const node = this.sprite("", x, y, size, "pet-puff");
      node.style.height = `${size}px`;
      node.style.background = color;
      const to = `translate(${between(-28, 28)}px, ${between(-rise, -4)}px) scale(1.1)`;
      this.play(node, [{ transform: "translate(-50%, -50%) scale(0.4)", opacity: 0.95 }, { transform: to, opacity: 0 }], { duration: between(380, 700), easing: OUT });
    }
  }

  stars(x: number, y: number) {
    if (this.isQuiet()) return;
    for (let i = 0; i < 9; i++) {
      const node = this.sprite(starSvg(pickOne(["#f6bd45", "#2f6fed", "#35a58f", "#ee8ba4"])), x, y, 14);
      const angle = (i / 9) * Math.PI * 2;
      const radius = between(34, 60);
      const at = (scale: number, drop: number, turn: number, size: number) =>
        `translate(${Math.cos(angle) * radius * scale}px, ${Math.sin(angle) * radius * scale + drop}px) scale(${size}) rotate(${turn}deg)`;
      this.play(
        node,
        [
          { transform: "translate(-50%, -50%) scale(0.2)", opacity: 1 },
          { transform: at(1, -14, 160, 1), opacity: 1, offset: 0.6 },
          { transform: at(1.1, 14, 220, 0.5), opacity: 0 },
        ],
        { duration: 900, easing: OUT },
      );
    }
  }

  // Mảnh vỏ trứng văng lên rồi rơi xuống.
  shard(svg: string, x: number, y: number, width: number, side: number) {
    const at = (dx: number, dy: number, turn: number) => `translate(${side * dx}px, ${dy}px) rotate(${side * turn}deg)`;
    const frames = [
      { transform: at(0, 0, 0), opacity: 1, easing: "cubic-bezier(0.2, 0.7, 0.5, 1)" },
      { transform: at(84, -78, 100), opacity: 1, offset: 0.4, easing: "cubic-bezier(0.5, 0, 0.8, 0.5)" },
      { transform: at(150, 40, 230), opacity: 1, offset: 0.85 },
      { transform: at(154, 40, 234), opacity: 0 },
    ];
    this.play(this.sprite(svg, x - width / 2, y, width), frames, { duration: 1100 });
  }

  // Cái ổ trống ở lại một lúc rồi mờ đi.
  leave(svg: string, x: number, y: number, width: number) {
    const node = this.sprite(svg, x, y, width);
    node.style.transformOrigin = "50% 92%";
    const frames = [
      { transform: "none", opacity: 1 },
      { transform: "scale(1.07, 0.88)", opacity: 1, offset: 0.06 },
      { transform: "scale(0.98, 1.04)", opacity: 1, offset: 0.14 },
      { transform: "none", opacity: 1, offset: 0.2 },
      { transform: "none", opacity: 1, offset: 0.75 },
      { transform: "none", opacity: 0 },
    ];
    this.play(node, frames, { duration: 2400 });
  }

  heart(x: number, y: number) {
    const frames = [
      { transform: "translate(-50%, 0) scale(0.3)", opacity: 0 },
      { transform: "translate(-50%, -20px) scale(1.1)", opacity: 1, offset: 0.35 },
      { transform: "translate(-50%, -48px) scale(0.9)", opacity: 0 },
    ];
    this.play(this.sprite(SPRITE.heart, x, y, 18), frames, { duration: 1300, easing: OUT });
  }

  // Lông rơi lượn; rise: hất lên trước khi rơi.
  feather(x: number, y: number, color: string, rise = 0) {
    const sway = between(-1, 1);
    const at = (dx: number, dy: number, turn: number) => `translate(${sway * 40 + dx}px, ${dy - rise}px) rotate(${sway * 60 + turn}deg)`;
    const frames = [
      { transform: "translate(-50%, -50%) scale(0.5)", opacity: 0 },
      { transform: at(0, 0, 0), opacity: 1, offset: 0.25 },
      { transform: at(20, 40, 50), opacity: 1, offset: 0.6 },
      { transform: at(-8, 84, -30), opacity: 0 },
    ];
    this.play(this.sprite(featherSvg(color), x, y, 13), frames, { duration: between(1500, 2300), easing: "ease-in-out" });
  }

  // Vòng tròn lan ra (gầm, gáy).
  ring(x: number, y: number, color: string) {
    const node = this.sprite("", x, y, 44, "pet-ring");
    node.style.borderColor = color;
    this.play(node, [{ transform: "translate(-50%, -50%) scale(0.3)", opacity: 0.9 }, { transform: "translate(-50%, -50%) scale(5)", opacity: 0 }], { duration: 900, easing: OUT });
  }

  // Đồng xu bật lên rồi rơi xuống.
  toss(svg: string, x: number, y: number, width: number, dx: number, height: number, duration = 1100) {
    const landed = `translate(${dx}px, 20px) rotate(420deg)`;
    const frames = [
      { transform: "translate(-50%, -50%)", easing: "cubic-bezier(0.2, 0.7, 0.5, 1)" },
      { transform: `translate(${dx * 0.5}px, ${-height}px) rotate(200deg)`, offset: 0.45, easing: "cubic-bezier(0.5, 0, 0.8, 0.4)" },
      { transform: landed, opacity: 1, offset: 0.92 },
      { transform: landed, opacity: 0 },
    ];
    this.play(this.sprite(svg, x, y, width), frames, { duration });
  }

  flower(x: number, ground: number, delay: number, duration: number) {
    const node = this.sprite(flowerSvg(pickOne(["#f59ab0", "#f6c544", "#a48be0", "#8fbbe6"])), x - 10, ground - 29, 20);
    node.style.transformOrigin = "50% 100%";
    const frames = [
      { transform: "scale(0)" },
      { transform: "scale(1.15)", offset: 0.12 },
      { transform: "scale(1)", offset: 0.2 },
      { transform: "scale(1)", offset: 0.85 },
      { transform: "scale(0)" },
    ];
    this.play(node, frames, { duration, delay });
  }

  snore(x: number, y: number) {
    const node = this.sprite("", x, y, 12, "pet-snore");
    node.textContent = "z";
    const frames = [
      { transform: "scale(0.6)", opacity: 0 },
      { opacity: 0.9, offset: 0.3 },
      { transform: "translate(14px, -28px) scale(1.3)", opacity: 0 },
    ];
    this.play(node, frames, { duration: 1900 });
  }
}
