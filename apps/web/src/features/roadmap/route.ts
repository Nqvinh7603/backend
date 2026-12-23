// Toạ độ con đường tám trạm, tính theo phần trăm của khung vẽ. Ba cách xếp theo bề ngang: hẹp 2 cột, vừa 4 cột (đường gấp khúc qua lại),
// rộng 8 cột một hàng lượn sóng. Thuần số để test được; hình vẽ ở route-map.tsx.
export type Point = { x: number; y: number };
export type RouteLayout = { id: "narrow" | "medium" | "wide"; columns: number };
export const ROUTE_LAYOUTS: readonly RouteLayout[] = [
  { id: "narrow", columns: 2 },
  { id: "medium", columns: 4 },
  { id: "wide", columns: 8 },
];

// Tâm của trạm thứ index: hàng chẵn đi trái → phải, hàng lẻ đi ngược lại; một hàng duy nhất thì lên xuống xen kẽ.
export function stopPoint(index: number, count: number, columns: number): Point {
  const rows = Math.ceil(count / columns);
  const row = Math.floor(index / columns);
  const offset = index % columns;
  const column = row % 2 === 0 ? offset : columns - 1 - offset;
  const y = rows === 1 ? (index % 2 === 0 ? 62 : 30) : ((row + 0.5) / rows) * 100;
  return { x: ((column + 0.5) / columns) * 100, y };
}

export const between = (from: Point, to: Point, share: number): Point => ({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
