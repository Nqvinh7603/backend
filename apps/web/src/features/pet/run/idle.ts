import { clamp, easeInOut } from "./math";

// Cử chỉ lúc rảnh: mỗi cử chỉ là một hàm của thời gian, trả về tư thế; máy chạy (engine.ts) áp vào con vật. Không dùng gì ngoài t
// nên test được. Góc tay: dương là đưa ra ngoài và lên trên, âm là đưa vào giữa (lên mặt).
export type Gesture = {
  // Góc tay trái, tay phải trên hình; lift: nhấc cả tay lên để với tới mặt.
  arms?: [number, number];
  lift?: [number, number];
  // Đầu lệch x, y và nghiêng.
  head?: [number, number, number];
  ears?: [number, number];
  face?: [number, number];
  squash?: number;
  isShut?: boolean;
  isOpen?: boolean;
};
// burst: lúc nào thì bật hơi ra (hắt xì).
export type IdleAct = { duration: number; at: (t: number) => Gesture; burst?: number };

// Lên trong `edge` giây đầu, xuống trong `edge` giây cuối.
const hold = (t: number, duration: number, edge = 0.3) => easeInOut(clamp(Math.min(t, duration - t) / edge, 0, 1));

const yawn: IdleAct = {
  duration: 2.1,
  at(t) {
    const k = hold(t, 2.1, 0.55);
    return { arms: [0, -138 * k], lift: [0, 12 * k], head: [0, -3 * k, -6 * k], ears: [-14 * k, -14 * k], squash: 1 + 0.05 * k, isShut: k > 0.3, isOpen: k > 0.45 };
  },
};

const lookAround: IdleAct = {
  duration: 2.8,
  at(t) {
    const side = t < 1.3 ? -hold(t, 1.3, 0.25) : hold(t - 1.4, 1.4, 0.25);
    return { head: [side * 5, 0, side * 4], face: [side * 5, -1], ears: [6 * Math.abs(side), 6 * Math.abs(side)] };
  },
};

const wave: IdleAct = {
  duration: 1.9,
  at(t) {
    const k = hold(t, 1.9, 0.28);
    return { arms: [0, (128 + Math.sin(t * 13) * 20) * k], head: [2 * k, 0, 6 * k], ears: [0, 5 * k] };
  },
};

const wash: IdleAct = {
  duration: 2.8,
  at(t) {
    const k = hold(t, 2.8, 0.3);
    const rub = Math.sin(t * 11);
    return { arms: [(-142 + rub * 16) * k, (-142 - rub * 16) * k], lift: [(17 + rub * 5) * k, (17 - rub * 5) * k], head: [rub * 1.5 * k, 3 * k, rub * 3 * k], ears: [-8 * k, -8 * k], isShut: k > 0.6 };
  },
};

const scratch: IdleAct = {
  duration: 2.2,
  at(t) {
    const k = hold(t, 2.2, 0.3);
    const rub = Math.sin(t * 26);
    return { arms: [(150 + rub * 9) * k, 0], lift: [16 * k, 0], head: [-5 * k, 2 * k, (-11 + rub) * k], ears: [(-10 + rub * 9) * k, 0], isShut: k > 0.6 };
  },
};

const stretch: IdleAct = {
  duration: 1.9,
  at(t) {
    const k = hold(t, 1.9, 0.6);
    return { arms: [152 * k, 152 * k], head: [0, -4 * k, 0], ears: [-10 * k, -10 * k], squash: 1 + 0.09 * k, isShut: k > 0.4 };
  },
};

const SNEEZE_AT = 0.95;
const sneeze: IdleAct = {
  duration: 1.7,
  burst: SNEEZE_AT,
  at(t) {
    if (t < SNEEZE_AT) {
      const k = easeInOut(t / SNEEZE_AT);
      return { head: [0, -6 * k, -8 * k], ears: [-8 * k, -8 * k], squash: 1 + 0.06 * k, isShut: k > 0.35, isOpen: k > 0.6 };
    }
    const left = Math.max(0, 1 - (t - SNEEZE_AT) / 0.6);
    return { head: [0, 9 * left, 8 * left], ears: [16 * left, 16 * left], squash: 1 - 0.13 * left * left, isShut: left > 0.4 };
  },
};

export const IDLE_ACTS = { yawn, lookAround, wave, wash, scratch, stretch, sneeze } as const;
export type IdleName = keyof typeof IDLE_ACTS;
