import type { PetId } from "../garden";
import type { Actor } from "./actor";
import { SPRITE } from "./effects";
import { between, clamp, easeInOut, pickOne } from "./math";

// Tài riêng của từng con (bấm đúp, hay thỉnh thoảng tự trổ): chỉ để ngắm, không đổi vườn hay lịch ôn. Con non làm chưa tới nơi.
// Mỗi lần diễn là một đối tượng mới: run chạy mỗi khung hình với t (giây từ lúc bắt đầu), end dọn khi xong hoặc bị ngắt.
export type Performance = { duration: number; run: (t: number, dt: number) => void; end?: () => void };
type Skill = (p: Actor) => Performance;

// Việc chỉ làm một lần trong lượt diễn.
function onceEach() {
  const done = new Set<string>();
  return (key: string, action: () => void) => {
    if (done.has(key)) return;
    done.add(key);
    action();
  };
}

const wave = (t: number, speed: number, size: number) => 1 + Math.sin(t * speed) * size;

// Nảy tại chỗ: t đếm theo nhịp nảy.
function bounce(p: Actor, t: number, height: number) {
  const step = t % 1;
  p.hop = 4 * step * (1 - step) * height * p.unit;
  p.squash = 1 + Math.sin(step * Math.PI) * 0.07;
}

function stand(p: Actor) {
  p.hop = 0;
  p.squash = 1;
}

function cheer(p: Actor) {
  p.eyes(true, true);
}

// Rồng gọi mưa: mây chạy dọc vườn (nếu đang thấy vườn), tưới tới đâu cây rung tới đó.
const rong: Skill = (p) => {
  const once = onceEach();
  let cloud: HTMLElement | null = null;
  let path = { from: p.x - 70, to: p.x + 70, y: Math.max(66, p.y - p.width * 1.5), end: p.y, plots: [] as Element[] };
  function gather() {
    const garden = document.querySelector("[data-garden]");
    const box = garden?.getBoundingClientRect();
    if (garden && box && box.top < innerHeight - 160 && box.bottom > 160) {
      path = { from: box.left + 80, to: box.right - 80, y: Math.max(66, box.top + 26), end: box.bottom - 26, plots: [...garden.querySelectorAll("[data-plot]")] };
    }
    cloud = p.fx.sprite(SPRITE.cloud, 0, 0, 130);
    cloud.style.transform = "scale(0)";
  }
  return {
    duration: p.isAdult ? 4.4 : 1.7,
    run(t, dt) {
      if (t < 0.6) {
        p.squash = 1 + Math.sin((t / 0.6) * 1.57) * 0.12;
        return;
      }
      p.squash = wave(t, 18, 0.02);
      if (!p.isAdult) {
        once("burp", () => {
          p.yum(true);
          p.fx.puff(p.x, p.y - p.width * 0.3, "#a9cdf0", 7, 24);
          p.talk(p.lines.slip.rong);
        });
        if (t > 1.1) p.yum(false);
        return;
      }
      once("cloud", () => {
        p.yum(true);
        gather();
      });
      const progress = (t - 0.6) / 3.6;
      const x = path.from + (path.to - path.from) * easeInOut(clamp(progress, 0, 1));
      const size = clamp(Math.min(progress * 7, (1 - progress) * 7), 0, 1);
      if (cloud) cloud.style.transform = `translate(${x - 65}px, ${path.y - 26 + Math.sin(t * 3) * 3}px) scale(${size})`;
      if (size > 0.9 && Math.random() < dt * 60) {
        const drop = p.fx.sprite("", x + between(-50, 50), path.y + 20, 3, "pet-drop");
        const fall = `translateY(${path.end - path.y - 20}px)`;
        p.fx.play(drop, [{ transform: "none", opacity: 0.9 }, { transform: fall, opacity: 0.7 }], { duration: between(380, 520), easing: "ease-in" });
      }
      path.plots.forEach((plot, index) => {
        const box = plot.getBoundingClientRect();
        if (x > box.left + box.width / 2) once(`plot${index}`, () => plot.animate([{ transform: "scale(0.8, 0.6)" }, { transform: "scale(1.05, 1.1)", offset: 0.6 }, { transform: "none" }], { duration: 400, easing: "ease-out" }));
      });
      if (progress > 0.8) p.yum(false);
    },
    end: () => cloud?.remove(),
  };
};

// Lân lộn nhào ba vòng rồi thả một câu chúc.
const lan: Skill = (p) => {
  const once = onceEach();
  const flips = p.isAdult ? 3 : 1;
  const beat = 0.68;
  function unroll() {
    p.fx.puff(p.x, p.y, "#f6bd45", 10, 30);
    cheer(p);
    const side = p.x > innerWidth - 190 ? -1 : 1;
    const scroll = p.fx.sprite("<b></b><span></span><b></b>", clamp(p.x + side * p.width * 0.62 - 32, 10, innerWidth - 74), p.y - 112, 64, "pet-scroll");
    for (const word of pickOne(p.lines.wishes)) {
      const line = document.createElement("em");
      line.textContent = word;
      scroll.querySelector("span")?.append(line);
    }
    const closed = "inset(0 0 86% 0)";
    const open = "inset(0 0 0 0)";
    const frames = [
      { transform: "translateY(-8px)", clipPath: closed, opacity: 0 },
      { transform: "none", clipPath: closed, opacity: 1, offset: 0.08 },
      { clipPath: open, opacity: 1, offset: 0.26 },
      { clipPath: open, opacity: 1, offset: 0.88 },
      { clipPath: open, opacity: 0 },
    ];
    p.fx.play(scroll, frames, { duration: 3000, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
  }
  return {
    duration: p.isAdult ? 4.6 : 1.9,
    run(t) {
      const s = t - 0.2;
      if (s < 0) {
        p.squash = 1 - t * 0.9;
        return;
      }
      if (s < flips * beat) {
        const index = Math.floor(s / beat);
        const step = (s % beat) / beat;
        p.hop = 4 * step * (1 - step) * (p.isAdult ? 70 + index * 26 : 46) * p.unit;
        p.spin = easeInOut(step) * 360 * (index % 2 ? -1 : 1);
        p.squash = 1 + Math.sin(step * Math.PI) * 0.07;
        once(`flip${index}`, () => p.fx.puff(p.x, p.y, "#f6bd45", 7, 20));
        return;
      }
      p.hop = 0;
      p.squash = 1 + Math.sin((s - flips * beat) * 20) * 0.09 * Math.max(0, 1 - (s - flips * beat) * 3);
      if (p.isAdult) {
        p.spin = 0;
        once("scroll", unroll);
        return;
      }
      p.spin = -13 * Math.min(1, (1.7 - t) * 3);
      once("slip", () => {
        p.fx.puff(p.x, p.y, p.dust, 8, 18);
        p.eyes(true);
        p.talk(p.lines.slip.lan);
      });
    },
  };
};

// Rùa non xoay mai như con quay; rùa lớn mời kiếm bay một vòng rồi về lưng.
const rua: Skill = (p) => {
  const once = onceEach();
  if (!p.isAdult) {
    return {
      duration: 1.9,
      run(t) {
        p.setPose("side");
        p.inShell = t > 0.1 && t < 1.5;
        p.spin = p.inShell ? easeInOut((t - 0.1) / 1.4) * 1440 : 0;
        if (p.inShell && Math.random() < 0.2) p.fx.puff(p.x + between(-24, 24), p.y, p.dust, 1, 8);
        if (t < 1.5) return;
        once("slip", () => {
          p.setPose("front");
          p.talk(p.lines.slip.rua);
        });
      },
    };
  }
  let sword: HTMLElement | null = null;
  const homeX = p.x - p.width * 0.2;
  const homeY = p.y - p.width * 0.5;
  const lift = p.width * 0.75;
  function flight(q: number): [number, number, number] {
    if (q < 0.2) {
      const e = easeInOut(q / 0.2);
      return [homeX + (p.x - homeX) * e, homeY - lift * 0.9 * e, -40 + 400 * e];
    }
    if (q < 0.72) {
      const loop = (q - 0.2) / 0.52;
      const angle = loop * Math.PI * 4 - Math.PI / 2;
      return [p.x + Math.cos(angle) * p.width * 0.74 * Math.sin(loop * Math.PI), homeY - lift * 0.55 + Math.sin(angle) * lift * 0.35, 450 + (angle * 180) / Math.PI];
    }
    const e = easeInOut((q - 0.72) / 0.28);
    return [p.x + (homeX - p.x) * e, homeY - lift * 0.9 * (1 - e), -40 * e];
  }
  return {
    duration: 3.7,
    run(t) {
      p.squash = wave(t, 5, 0.015);
      once("draw", () => {
        p.show("sword", false);
        sword = p.fx.sprite(SPRITE.sword, 0, 0, p.width * 0.2);
      });
      const q = clamp(t / 3.4, 0, 1);
      const [x, y, turn] = flight(q);
      if (q > 0.72) once("stars", () => p.fx.stars(p.x, homeY - lift * 0.75));
      if (sword) sword.style.transform = `translate(${x - p.width * 0.1}px, ${y - p.width * 0.36}px) rotate(${turn}deg)`;
      // Về tới lưng thì tan vào vỏ kiếm đang đeo.
      if (sword) sword.style.opacity = String(clamp((1 - q) / 0.06, 0, 1));
      if (q > 0.94) once("sheathe", () => p.show("sword", true));
      if (q < 0.95 && Math.random() < 0.35) p.fx.puff(x, y, pickOne(["#f0ca63", "#fff0b8"]), 1, 10);
    },
    end() {
      sword?.remove();
      p.show("sword", true);
    },
  };
};

// Phượng xoè đuôi, lông rơi; phượng non mới hắt xì ra một cọng.
const phuong: Skill = (p) => {
  const once = onceEach();
  if (!p.isAdult) {
    return {
      duration: 1.6,
      run(t) {
        p.squash = t < 0.7 ? 1 + Math.sin((t / 0.7) * 1.57) * 0.1 : 1 - Math.max(0, 0.18 - (t - 0.7) * 0.4);
        once("shut", () => p.eyes(true));
        if (t < 0.7) return;
        once("slip", () => {
          p.fx.feather(p.x + 16, p.y - p.width * 0.4, "#f68f42", 28);
          p.fx.puff(p.x, p.y - p.width * 0.3, p.dust, 5, 20);
          p.talk(p.lines.slip.phuong);
          p.eyes(false);
        });
      },
    };
  }
  return {
    duration: 3.6,
    run(t, dt) {
      const q = t / 3.6;
      const spread = clamp(Math.min(q * 5, (1 - q) * 5), 0, 1);
      p.tail = 1 + 0.55 * easeInOut(spread);
      p.hop = easeInOut(spread) * 8;
      p.squash = wave(t, 6, 0.02);
      if (spread < 1) return;
      once("stars", () => {
        cheer(p);
        p.fx.stars(p.x, p.y - p.width * 0.6);
      });
      if (Math.random() < dt * 9) p.fx.feather(p.x + between(-60, 60), p.y - p.width * between(0.5, 1.1), pickOne(["#fbcb55", "#f68f42", "#dd4a60"]));
    },
  };
};

// Chuột làm mưa xu.
const ty: Skill = (p) => {
  const once = onceEach();
  return {
    duration: p.isAdult ? 2.8 : 1.8,
    run(t, dt) {
      p.squash = wave(t, 20, 0.04);
      if (!p.isAdult) {
        if (t > 0.5) once("coin", () => p.fx.toss(SPRITE.coin, p.x, p.y - p.width * 0.4, 14, 54, 32, 900));
        if (t > 1) once("slip", () => p.talk(p.lines.slip.ty));
        return;
      }
      p.yum(t > 0.3 && t < 2.3);
      if (t > 0.3 && t < 2.2 && Math.random() < dt * 16) p.fx.toss(SPRITE.coin, p.x, p.y - p.width * 0.55, between(12, 19), between(-120, 120), between(45, 110));
    },
  };
};

// Trâu dậm đất, chỗ đang đứng rung theo.
const suu: Skill = (p) => {
  const once = onceEach();
  const stomps = p.isAdult ? 3 : 1;
  const beat = 0.7;
  return {
    duration: p.isAdult ? 2.6 : 1.5,
    run(t) {
      if (t < stomps * beat) {
        const step = (t % beat) / beat;
        p.hop = 4 * step * (1 - step) * (p.isAdult ? 46 : 20) * p.unit;
        p.squash = step < 0.12 ? 0.86 : 1.04;
      } else stand(p);
      for (let k = 1; k <= stomps; k++) {
        if (t < k * beat) continue;
        once(`stomp${k}`, () => {
          p.squash = 0.8;
          p.fx.puff(p.x - 22, p.y, p.dust, 6, 24);
          p.fx.puff(p.x + 22, p.y, p.dust, 6, 24);
          if (!p.isAdult) return p.talk(p.lines.slip.suu);
          const shake = [{ transform: "none" }, { transform: "translateY(4px)" }, { transform: "translateY(-2px)" }, { transform: "none" }];
          p.standing().el?.animate(shake, { duration: 260 });
        });
      }
    },
  };
};

// Hổ gầm.
const dan: Skill = (p) => {
  const once = onceEach();
  return {
    duration: p.isAdult ? 2.4 : 1.4,
    run(t) {
      if (t < 0.5) {
        p.squash = 1 - t * 0.28;
        return;
      }
      p.yum(t < 1.9);
      p.squash = 1.08 + Math.sin(t * 40) * 0.015;
      if (!p.isAdult) return once("slip", () => p.talk(p.lines.slip.dan));
      for (let k = 0; k < 4; k++) if (t > 0.5 + k * 0.28) once(`ring${k}`, () => p.fx.ring(p.x, p.y - p.width * 0.42, "#f2a445"));
    },
  };
};

// Mèo vờn bướm; mèo lớn được bướm đậu lên đầu.
const mao: Skill = (p) => {
  const once = onceEach();
  const total = p.isAdult ? 3.8 : 2;
  let butterfly: HTMLElement | null = null;
  return {
    duration: total,
    run(t) {
      once("fly", () => (butterfly = p.fx.sprite(SPRITE.butterfly, 0, 0, 26)));
      const q = t / total;
      const settle = p.isAdult ? clamp((q - 0.78) / 0.12, 0, 1) : 0;
      const angle = t * 3.4;
      const x = p.x + Math.sin(angle) * p.width * 0.62 * (1 - settle);
      const y = p.y - p.width * (1 - 0.05 * settle) + Math.sin(angle * 2) * 20 * (1 - settle) + (p.isAdult ? p.width * 0.16 * settle : -q * 40);
      if (butterfly) butterfly.style.transform = `translate(${x - 13}px, ${y - 12}px) rotate(${Math.cos(angle) * 14 * (1 - settle)}deg)`;
      p.lookAt(x, y);
      if (settle < 1 && (p.isAdult || t < 1.2)) bounce(p, t * 1.5, p.isAdult ? 58 : 26);
      else stand(p);
      if (settle === 1) {
        once("land", () => {
          cheer(p);
          p.fx.heart(p.x + 18, p.y - p.width * 0.6);
        });
      }
      if (!p.isAdult && t > 1.2) once("slip", () => p.talk(p.lines.slip.mao));
    },
    end: () => butterfly?.remove(),
  };
};

// Rắn lột da: cọ mình rồi trườn ra, vui hẳn.
const ran: Skill = (p) => {
  const once = onceEach();
  return {
    duration: p.isAdult ? 2.6 : 1.7,
    run(t) {
      if (!p.isAdult) {
        const calm = Math.max(0, 1.2 - t);
        p.spin = Math.sin(t * 14) * 10 * calm;
        p.squash = 1 + Math.sin(t * 18) * 0.08 * calm;
        if (t > 1) once("slip", () => p.talk(p.lines.slip.ran));
        return;
      }
      if (t < 1) {
        p.spin = Math.sin(t * 34) * 3.5;
        p.squash = 1 + t * 0.06;
        return;
      }
      p.spin = 0;
      once("shed", () => {
        p.fx.puff(p.x, p.y - p.width * 0.2, "#e8f1de", 12, 40);
        p.fx.stars(p.x, p.y - p.width * 0.4);
        cheer(p);
      });
      p.hop = Math.abs(Math.sin((t - 1) * 6)) * 22 * p.unit * Math.max(0, 1 - (t - 1) / 1.4);
      p.squash = 1;
    },
  };
};

// Ngựa phi hết chỗ đang đứng, chạm mép thì quay đầu.
const ngo: Skill = (p) => {
  const once = onceEach();
  const start = p.standing();
  let way = p.x < (start.left + start.right) / 2 ? 1 : -1;
  return {
    duration: p.isAdult ? 3.2 : 1.7,
    run(t, dt) {
      if (!p.isAdult && t > 1.05) {
        p.stride = 0;
        p.setPose("front");
        once("slip", () => p.talk(p.lines.slip.ngo));
        return;
      }
      const ground = p.standing();
      p.setPose("side");
      p.dir = way;
      p.x += way * (p.isAdult ? 600 : 170) * dt;
      if (p.x > ground.right || p.x < ground.left) {
        p.x = clamp(p.x, ground.left, ground.right);
        way *= -1;
        p.fx.puff(p.x, p.y, p.dust, 5, 20);
      }
      p.phase += dt * (p.isAdult ? 24 : 15);
      p.stride = 36;
      if (Math.random() < dt * 24) p.fx.puff(p.x - way * 28, p.y - between(0, 8), p.dust, 1, 14);
    },
  };
};

// Dê nhảy cao, chạm đất chỗ nào hoa mọc chỗ đó.
const mui: Skill = (p) => {
  const once = onceEach();
  const beat = 0.95;
  function bloom(k: number) {
    p.fx.puff(p.x, p.y, p.dust, 8, 24);
    const ground = p.standing();
    for (let i = 0; i < 5; i++) {
      const x = p.x + (i - 2) * 22 * k + between(-6, 6);
      if (x > ground.left && x < ground.right) p.fx.flower(x, p.y, i * 50, 3200 - k * 500);
    }
  }
  return {
    duration: p.isAdult ? 3.4 : 1.7,
    run(t) {
      if (!p.isAdult) {
        if (t < 0.8) return bounce(p, t / 0.8, 34);
        stand(p);
        once("slip", () => {
          p.fx.puff(p.x, p.y, p.dust, 4);
          p.talk(p.lines.slip.mui);
        });
        return;
      }
      if (t < beat * 2) bounce(p, t / beat, 190);
      else stand(p);
      for (let k = 1; k < 3; k++) if (t >= k * beat) once(`bloom${k}`, () => bloom(k));
    },
  };
};

// Khỉ múa gậy; khỉ non trượt vỏ chuối.
const than: Skill = (p) => {
  const once = onceEach();
  let staff: HTMLElement | null = null;
  const width = p.width * 0.85;
  return {
    duration: p.isAdult ? 3.4 : 1.7,
    run(t) {
      if (!p.isAdult) {
        if (t < 0.6) return bounce(p, t / 0.6, 40);
        p.hop = 0;
        p.spin = -22 * Math.min(1, (1.7 - t) * 2.5);
        once("slip", () => {
          p.fx.puff(p.x, p.y, "#f6d565", 7, 20);
          p.talk(p.lines.slip.than);
        });
        return;
      }
      once("staff", () => (staff = p.fx.sprite(SPRITE.staff, 0, 0, width)));
      const q = t / 3.4;
      const isSpinning = q < 0.7;
      const length = isSpinning ? 0.8 + q * 0.4 : 1.08 + Math.sin(((q - 0.7) / 0.3) * Math.PI) * 1.1;
      const grow = clamp(Math.min(q * 9, (1 - q) * 9), 0, 1);
      const y = p.y - p.width * (0.55 + 0.3 * Math.min(1, q * 4)) - p.hop;
      if (staff) staff.style.transform = `translate(${p.x - width / 2}px, ${y}px) rotate(${isSpinning ? t * 760 : 0}deg) scale(${length * grow}, 1)`;
      if (isSpinning) return bounce(p, t * 1.6, 30);
      stand(p);
      once("pose", () => {
        p.fx.stars(p.x, p.y - p.width * 0.8);
        cheer(p);
      });
    },
    end: () => staff?.remove(),
  };
};

// Gà gáy.
const dau: Skill = (p) => {
  const once = onceEach();
  return {
    duration: p.isAdult ? 3 : 1.4,
    run(t) {
      if (t < 0.5) {
        p.squash = 1 - t * 0.24;
        return;
      }
      p.yum(t < (p.isAdult ? 2.2 : 0.9));
      p.squash = 1.1 + Math.sin(t * 22) * 0.02;
      once("crow", () => p.talk(p.isAdult ? p.lines.crow : p.lines.slip.dau, p.isAdult ? 1900 : undefined));
      if (!p.isAdult) return;
      p.spin = -7;
      for (let k = 0; k < 3; k++) if (t > 0.6 + k * 0.35) once(`ring${k}`, () => p.fx.ring(p.x, p.y - p.width * 0.6, "#f6c544"));
    },
  };
};

// Chó bắt đĩa bay; chó non đuổi theo đuôi mình.
const tuat: Skill = (p) => {
  const once = onceEach();
  let disc: HTMLElement | null = null;
  const side = p.x > innerWidth / 2 ? -1 : 1;
  const reach = 112 * p.unit;
  return {
    duration: p.isAdult ? 3 : 1.8,
    run(t, dt) {
      if (!p.isAdult) {
        if (t < 1.1) {
          p.setPose("side");
          p.dir = Math.floor(t * 7) % 2 ? -1 : 1;
          p.stride = 30;
          p.phase += dt * 21;
          return;
        }
        p.stride = 0;
        p.setPose("front");
        once("slip", () => p.talk(p.lines.slip.tuat));
        return;
      }
      once("throw", () => (disc = p.fx.sprite(SPRITE.disc, 0, 0, 34)));
      const q = clamp(t / 1.3, 0, 1);
      if (q < 1) {
        p.setPose("side");
        p.dir = side;
        const x = p.x + side * (1 - q) * Math.min(620, innerWidth * 0.6);
        const y = p.y - p.width * 0.9 - reach - Math.sin(q * Math.PI) * 40;
        if (disc) disc.style.transform = `translate(${x - 17}px, ${y - 6}px) rotate(${Math.sin(q * 9) * 12}deg)`;
        const jump = clamp((q - 0.62) / 0.38, 0, 1);
        p.hop = easeInOut(jump) * reach;
        p.stride = jump ? -26 : 0;
        p.squash = jump ? 1.06 : 0.92;
        return;
      }
      const drop = clamp((t - 1.3) / 0.4, 0, 1);
      p.hop = reach * (1 - drop * drop);
      p.stride = 0;
      p.squash = 1;
      if (drop === 1) {
        p.setPose("front");
        once("catch", () => {
          p.fx.puff(p.x, p.y, p.dust, 8);
          cheer(p);
          p.fx.heart(p.x + 22, p.y - p.width * 0.6);
        });
      }
      const isSide = p.pose === "side";
      if (disc) disc.style.transform = `translate(${p.x - 17 + (isSide ? p.dir * p.width * 0.22 : 0)}px, ${p.y - p.hop - p.width * (isSide ? 0.44 : 0.36)}px)`;
    },
    end: () => disc?.remove(),
  };
};

// Heo phình to như bong bóng, bay lên rồi xì hơi.
const hoi: Skill = (p) => {
  const once = onceEach();
  return {
    duration: p.isAdult ? 3.6 : 1.8,
    run(t) {
      if (!p.isAdult) {
        p.zoom = 1 + 0.22 * Math.sin(Math.min(1, t) * Math.PI);
        if (t < 1) return;
        once("slip", () => {
          p.fx.puff(p.x, p.y - p.width * 0.3, p.dust, 5, 20);
          p.talk(p.lines.slip.hoi);
        });
        return;
      }
      const up = clamp(t / 1.3, 0, 1);
      const down = clamp((t - 2.2) / 1.1, 0, 1);
      const isLeaking = down > 0 && down < 1;
      p.zoom = 1 + 0.5 * easeInOut(up) * (1 - down);
      p.hop = (easeInOut(up) * 120 + Math.sin(t * 3) * 6 * up) * p.unit * (1 - down * down);
      p.spin = isLeaking ? Math.sin(down * 20) * 24 : Math.sin(t * 3) * 4 * up * (1 - down);
      p.yum(isLeaking);
      if (isLeaking && Math.random() < 0.5) p.fx.puff(p.x + between(-14, 14), p.y - p.hop, p.dust, 1, 20);
      if (down < 1) return;
      once("land", () => {
        p.fx.puff(p.x, p.y, p.dust, 9);
        cheer(p);
      });
    },
  };
};

export const SKILLS: Record<PetId, Skill> = { ty, suu, dan, mao, rong, ran, ngo, mui, than, dau, tuat, hoi, lan, rua, phuong };
