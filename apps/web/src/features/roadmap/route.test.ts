import { describe, expect, it } from "vitest";
import { between, ROUTE_LAYOUTS, stopPoint } from "./route";

describe("con đường tám trạm", () => {
  it.each(ROUTE_LAYOUTS)("given $columns cột, then trạm nằm trong khung, không trùng nhau, trạm kề nhau ở ô kề nhau", ({ columns }) => {
    const points = Array.from({ length: 8 }, (_, index) => stopPoint(index, 8, columns));
    for (const { x, y } of points) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(100);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(100);
    }
    expect(new Set(points.map(({ x, y }) => `${x},${y}`)).size).toBe(8);
    for (let index = 1; index < 8; index++) expect(Math.abs(points[index].x - points[index - 1].x)).toBeLessThanOrEqual(100 / columns + 0.001);
  });

  it("given đã học một nửa chặng, then điểm nằm giữa hai trạm", () => {
    expect(between({ x: 0, y: 0 }, { x: 10, y: 20 }, 0.5)).toEqual({ x: 5, y: 10 });
  });
});
