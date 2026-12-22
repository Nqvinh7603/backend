// Gói tin chạy trên trục giữa của "Hệ thống của bạn": chỉ giữa các phần đã học ít nhất một câu. Canvas chỉ rộng bằng cái trục, dừng khi ra
// khỏi tầm nhìn hoặc tab ẩn; giảm chuyển động thì không chạy (đường dây vẽ sẵn bằng CSS).
type Port = { x: number; y: number; color: string };
type Packet = { points: [number, number][]; length: number; at: number; color: string };

const SPEED = 240; // px mỗi giây
const EVERY = 520; // ms giữa hai gói
const SIZE = 12;

export function startFlow(canvas: HTMLCanvasElement, map: HTMLElement): () => void {
  const context = canvas.getContext("2d");
  if (!context || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  let ports: Port[] = [];
  let packets: Packet[] = [];
  let [width, height, frame, last, wait, turn] = [0, 0, 0, 0, 0, 0];
  let isVisible = false;

  function measure() {
    const box = canvas.getBoundingClientRect();
    const scale = Math.min(2, devicePixelRatio);
    [width, height] = [box.width, box.height];
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context!.setTransform(scale, 0, 0, scale, 0, 0);
    const isDark = document.documentElement.classList.contains("dark");
    ports = [...map.querySelectorAll<HTMLElement>("[data-started]")].map((part) => {
      const rect = part.getBoundingClientRect();
      const color = getComputedStyle(part).getPropertyValue(isDark ? "--nb-light" : "--nb-c").trim();
      const [x, y] = [rect.left + rect.width / 2 - box.left, rect.top + rect.height / 2 - box.top];
      return width > height ? { x, y: y < 0 ? 0 : height, color } : { x: x < 0 ? 0 : width, y, color };
    });
    packets = [];
  }
  function spawn() {
    if (ports.length < 2) return;
    const from = ports[turn % ports.length];
    const to = ports[(turn + 1 + (Math.floor(turn / ports.length) % (ports.length - 1))) % ports.length];
    turn++;
    const points: [number, number][] = width > height ? [[from.x, from.y], [from.x, height / 2], [to.x, height / 2], [to.x, to.y]] : [[from.x, from.y], [width / 2, from.y], [width / 2, to.y], [to.x, to.y]];
    const length = points.slice(1).reduce((sum, [x, y], index) => sum + Math.abs(x - points[index][0]) + Math.abs(y - points[index][1]), 0);
    packets.push({ points, length, at: 0, color: from.color });
  }
  function draw(now: number) {
    const passed = Math.min(50, Math.max(0, now - last));
    last = now;
    wait -= passed;
    if (wait <= 0) {
      spawn();
      wait = EVERY;
    }
    context!.clearRect(0, 0, width, height);
    for (const packet of packets) {
      packet.at += (SPEED * passed) / 1000;
      let left = packet.at;
      for (let index = 1; index < packet.points.length; index++) {
        const [ax, ay] = packet.points[index - 1];
        const [bx, by] = packet.points[index];
        const leg = Math.abs(bx - ax) + Math.abs(by - ay);
        if (left <= leg) {
          const share = leg ? left / leg : 0;
          context!.fillStyle = packet.color;
          context!.fillRect(ax + (bx - ax) * share - SIZE / 2, ay + (by - ay) * share - SIZE / 2, SIZE, SIZE);
          break;
        }
        left -= leg;
      }
    }
    packets = packets.filter((packet) => packet.at < packet.length);
    frame = requestAnimationFrame(draw);
  }
  function update() {
    const shouldRun = isVisible && document.visibilityState === "visible" && ports.length > 1;
    if (shouldRun && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(draw);
    } else if (!shouldRun && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  const sight = new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    update();
  });
  const refresh = () => {
    measure();
    update();
  };
  const size = new ResizeObserver(refresh);
  const theme = new MutationObserver(refresh);
  sight.observe(canvas);
  size.observe(map);
  theme.observe(document.documentElement, { attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", update);
  return () => {
    cancelAnimationFrame(frame);
    context.clearRect(0, 0, width, height);
    sight.disconnect();
    size.disconnect();
    theme.disconnect();
    document.removeEventListener("visibilitychange", update);
  };
}
