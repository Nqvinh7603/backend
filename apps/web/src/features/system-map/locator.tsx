import { cn } from "@/lib/utils";
import type { PartId } from "./topology";

// Ký hiệu vị trí: bản đồ hệ thống thu nhỏ còn khối và dây, khối của chủ đề đang học tô đặc. Cùng bố cục với bản lớn nên người
// đọc nhận ra "đang ở đâu" ngay cả khi chưa đọc chữ. Trang trí (tên chủ đề luôn đứng cạnh), nên ẩn với trình đọc màn hình.
export const LOCATOR_RECTS: Record<PartId, readonly [number, number, number]> = {
  client: [0.5, 11.5, 7],
  lb: [12.5, 11.5, 7],
  api1: [26.5, 0.5, 9],
  ci: [26.5, 11.5, 9],
  api2: [26.5, 22.5, 9],
  redis: [42.5, 0.5, 9],
  db: [42.5, 11.5, 9],
  kafka: [42.5, 22.5, 9],
  worker: [56.5, 22.5, 7],
};
export const LOCATOR_WIRES = "M7.5 14h5M19.5 14H23M23 3v22M23 3h3.5M23 25h3.5M35.5 3h7M35.5 25h7M39 3v22M39 14h3.5M51.5 25h5";

export function SystemLocator({ parts, className }: { parts: readonly PartId[]; className?: string }) {
  return (
    <svg viewBox="0 0 64 28" className={cn("h-7 w-16 shrink-0", className)} fill="none" aria-hidden="true">
      <path d={LOCATOR_WIRES} className="stroke-border-strong" />
      {(Object.keys(LOCATOR_RECTS) as PartId[]).map((part) => {
        const [x, y, width] = LOCATOR_RECTS[part];
        return <rect key={part} x={x} y={y} width={width} height={5} className={parts.includes(part) ? "fill-primary stroke-primary" : "fill-card stroke-border-strong"} />;
      })}
    </svg>
  );
}
