import type { Pose } from "../run/actor";

// Đuôi mềm: một chuỗi đốt, mỗi đốt lệch thêm một góc so với đốt trước. Bản vẽ tĩnh và máy chạy (run/rig.ts) dùng chung hàm này,
// máy chạy chỉ đổi lúc lắc theo thời gian. Góc tính bằng độ: 0 là sang phải, -90 là lên trên.
export type Tail = {
  color: string;
  // Bề dày ở gốc, giữa, ngọn.
  widths: [number, number, number];
  length: number;
  // Gốc đuôi x, y, góc lúc ra khỏi thân, và tổng góc cuộn tới ngọn.
  front: [number, number, number, number];
  side: [number, number, number, number];
  // Khoang màu trên đuôi: từ đâu tới đâu (0–1).
  marks?: [number, number, string][];
  // Hình gắn ở ngọn, vẽ từ gốc toạ độ, hướng sang phải.
  end?: string;
};

export type Sway = { time: number; swing: number; stretch: number };
export type TailShape = { body: string; marks: string[]; end: string };

const JOINTS = 18;
const RAD = Math.PI / 180;
const mix = (a: number, b: number, f: number) => a + (b - a) * f;

export function tailShape(tail: Tail, pose: Pose, { time, swing, stretch }: Sway): TailShape {
  const [x0, y0, start, curl] = tail[pose];
  const [base, middle, tip] = tail.widths;
  const step = tail.length / JOINTS;
  const left: string[] = [];
  const right: string[] = [];
  let x = x0;
  let y = y0;
  let angle = start;
  for (let i = 0; i <= JOINTS; i++) {
    const f = i / JOINTS;
    angle = start + curl * (1 - stretch * 0.6) * f + swing * Math.sin(time - f * 2.6) * (0.2 + f);
    const half = (f < 0.5 ? mix(base, middle, f * 2) : mix(middle, tip, f * 2 - 1)) / 2;
    const nx = -Math.sin(angle * RAD) * half;
    const ny = Math.cos(angle * RAD) * half;
    left.push(`${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`);
    right.push(`${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`);
    if (i < JOINTS) {
      x += Math.cos(angle * RAD) * step;
      y += Math.sin(angle * RAD) * step;
    }
  }
  const cut = (from: number, to: number) => {
    const [a, b] = [Math.round(from * JOINTS), Math.round(to * JOINTS)];
    const back = right.slice(a, b + 1).reverse();
    const round = to === 1 ? `A${tip / 2} ${tip / 2} 0 0 0 ${back[0]}` : `L${back[0]}`;
    return `M${left.slice(a, b + 1).join("L")}${round}L${back.slice(1).join("L")}Z`;
  };
  return {
    body: cut(0, 1),
    marks: (tail.marks ?? []).map(([from, to]) => cut(from, to)),
    end: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)})`,
  };
}

export function tailSvg(tail: Tail, pose: Pose) {
  const shape = tailShape(tail, pose, { time: 0, swing: 0, stretch: 0 });
  return `<path data-p="chain" d="${shape.body}" fill="${tail.color}"/>${shape.marks
    .map((d, index) => `<path data-p="chainMark" data-i="${index}" d="${d}" fill="${tail.marks![index][2]}"/>`)
    .join("")}${tail.end ? `<g data-p="chainEnd" transform="${shape.end}">${tail.end}</g>` : ""}`;
}

// Thân rắn khi đi ngang: sóng chạy từ đuôi tới cổ rồi ngóc lên đỡ đầu; thon ở đuôi. spine: đường giữa lưng, để chấm hoa.
export function snakeShape(height: number, shift: number) {
  const points: [number, number][] = [];
  for (let i = 0; i <= 26; i++) {
    const f = i / 26;
    points.push([14 + f * 126, 170 - (1 - f * 0.3) * height * (1 + Math.sin(f * 11 - shift))]);
  }
  const [x0, y0] = points[points.length - 1];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    const at = (a: number, b: number, c: number, d: number) => (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d;
    points.push([at(x0, x0 + 22, 178, 170), at(y0, y0 + 2, 158, 112)]);
  }
  const left: string[] = [];
  const right: string[] = [];
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(points.length - 1, i + 1)];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    const half = 2.5 + 10.5 * Math.min(1, i / 13) ** 0.8;
    const [nx, ny] = [(-(by - ay) / long) * half, ((bx - ax) / long) * half];
    left.push(`${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`);
    right.push(`${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`);
  });
  const spine = points.slice(5).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`);
  return { body: `M${left.join("L")}L${right.reverse().join("L")}Z`, spine: `M${spine.join("L")}` };
}
