import type { Ground } from "./actor";

// Chỗ đứng trên trang: sàn (đáy màn hình, trên thanh tab đáy ở điện thoại) và mép trên của các thẻ đang thấy.
// Con vật chỉ ở trong cột nội dung: không chạy lên menu bên trái, không vào góc phải dưới của Otto và nút báo lỗi.
const OTTO_CORNER = 84;
const MIN_WIDTH = 200;
const MAX_GROUNDS = 10;
const LIST_MS = 1500;
const CARDS = "#main [data-ground], #main .rounded-2xl.border, #main .rounded-3xl.border";

export type Walls = { left: number; right: number; floor: number; top: number };

export class Terrain {
  private cards: Element[] = [];
  private listedAt = -Infinity;
  private walls: Walls | null = null;
  // Nửa bề ngang con vật: tâm của nó không tới sát tường.
  margin = 40;
  // Con vật cần ngần này px phía trên mép thẻ thì mới đứng lên (không chui dưới thanh đầu trang).
  headroom = 150;

  // Gọi khi cỡ cửa sổ hay trang đổi.
  reset() {
    this.walls = null;
    this.listedAt = -Infinity;
  }

  room(): Walls {
    if (this.walls) return this.walls;
    const main = document.getElementById("main")?.getBoundingClientRect();
    const tabs = document.querySelector(".shell-bottom-bar")?.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const left = Math.max(0, main?.left ?? 0) + this.margin;
    const right = Math.max(left + 40, width - OTTO_CORNER - this.margin);
    this.walls = { left, right, floor: (tabs && tabs.height > 0 ? tabs.top : innerHeight) - 2, top: this.headroom };
    return this.walls;
  }

  floor(): Ground {
    const { left, right, floor } = this.room();
    return { el: null, left, right, y: floor };
  }

  // Đo lại một chỗ đứng (trang cuộn thì mép thẻ đổi chỗ).
  measure(el: Element | null): Ground {
    if (!el) return this.floor();
    const { left, right } = this.room();
    const box = el.getBoundingClientRect();
    return { el, left: Math.max(left, box.left + 24), right: Math.min(right, box.right - 24), y: box.top + 1 };
  }

  isVisible(ground: Ground) {
    return ground.y >= this.headroom && ground.y <= this.room().floor + 1 && ground.right - ground.left > 60;
  }

  all(now: number): Ground[] {
    if (now - this.listedAt > LIST_MS) {
      this.listedAt = now;
      const { floor } = this.room();
      this.cards = [...document.querySelectorAll(CARDS)]
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return box.width > MIN_WIDTH && box.top > this.headroom && box.top < floor - 50;
        })
        .slice(0, MAX_GROUNDS);
    }
    const cards = this.cards.filter((el) => el.isConnected).map((el) => this.measure(el));
    return [this.floor(), ...cards.filter((ground) => this.isVisible(ground) && ground.y < this.room().floor - 50)];
  }
}
