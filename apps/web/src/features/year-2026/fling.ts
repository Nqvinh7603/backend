// Cú ném thẻ: quỹ đạo thật (vận tốc đầu + trọng lực + xoay), lấy mẫu 60 lần mỗi giây thành keyframe tuyến tính cho Element.animate.
// Vuốt mạnh thì bay nhanh và xa, bấm nút thì được đẩy một lực vừa tay. Hàm thuần, không đụng DOM.
export type Direction = "yes" | "no";
export type Throw = { direction: Direction; vx: number; vy: number };
export type Pose = { x: number; y: number; rotate: number };

export const REST: Pose = { x: 0, y: 0, rotate: 0 };
const GRAVITY = 2400;
const MIN_SPEED = 820;
const MAX_SPEED = 2600;
const TOSS_UP = -210;
const MAX_SECONDS = 0.7;
const STEP = 1 / 60;

export const poseTransform = ({ x, y, rotate }: Pose) => `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rotate.toFixed(2)}deg)`;

// Thẻ nghiêng theo tay; nắm nửa dưới thì nghiêng ngược lại, như thẻ giấy thật.
export function dragPose(dx: number, dy: number, width: number, isLowGrip: boolean): Pose {
  return { x: dx, y: dy * 0.35, rotate: (dx / Math.max(width, 1)) * 13 * (isLowGrip ? -1 : 1) };
}

export function flingFrames(from: Pose, { direction, vx, vy }: Throw, width: number) {
  const sign = direction === "yes" ? 1 : -1;
  const speed = sign * Math.min(MAX_SPEED, Math.max(MIN_SPEED, sign * vx));
  const lift = Math.min(500, Math.max(-700, vy === 0 ? TOSS_UP : vy));
  const spin = (from.rotate < 0 !== sign < 0 && from.rotate !== 0 ? -sign : sign) * (26 + Math.abs(speed) / 45);
  const far = width * 1.25;
  const frames: { transform: string; opacity: number }[] = [];
  let t = 0;
  for (; t <= MAX_SECONDS; t += STEP) {
    const x = from.x + speed * t;
    const progress = Math.min(1, Math.abs(x) / far);
    frames.push({ transform: poseTransform({ x, y: from.y + lift * t + (GRAVITY * t * t) / 2, rotate: from.rotate + spin * t }), opacity: progress < 0.6 ? 1 : Math.max(0, 1 - (progress - 0.6) / 0.4) });
    if (progress >= 1) break;
  }
  frames[frames.length - 1].opacity = 0;
  return { frames, duration: Math.round((frames.length - 1) * STEP * 1000) };
}
