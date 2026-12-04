import { describe, expect, it } from "vitest";
import { diagramNaturalSize, edgeHints, fitTransform, inlineDiagramWidth, zoomAroundCenter } from "./zoom-math";

describe("inlineDiagramWidth", () => {
  it("keeps a narrow diagram at its natural width", () => {
    expect(inlineDiagramWidth(400, 700)).toEqual({ width: 400, scale: 1, overflow: false });
  });
  it("given a diagram a little wider than the column, when laid out, then it shrinks to the column without scrolling", () => {
    expect(inlineDiagramWidth(800, 700)).toEqual({ width: 700, scale: 0.875, overflow: false });
  });
  it("given a very wide diagram, when laid out, then it never shrinks below 80% (15px text stays >= 12px) and scrolls", () => {
    const r = inlineDiagramWidth(1339, 288);
    expect(r.scale).toBeCloseTo(0.8);
    expect(r.overflow).toBe(true);
    expect(15 * r.scale).toBeGreaterThanOrEqual(12);
  });
});

describe("edgeHints", () => {
  it("no overflow, no hints", () => {
    expect(edgeHints(0, 700, 700)).toEqual({ overflow: false, left: false, right: false });
  });
  it("overflowing at the start shows the right hint only", () => {
    expect(edgeHints(0, 1600, 700)).toEqual({ overflow: true, left: false, right: true });
  });
  it("scrolled to the end hides the right hint (fractional scrollLeft)", () => {
    expect(edgeHints(899.6, 1600, 700)).toEqual({ overflow: true, left: true, right: false });
  });
});

describe("fitTransform", () => {
  it("fits a wide diagram by width and centres it", () => {
    const t = fitTransform({ width: 2000, height: 400 }, { width: 1048, height: 800 }, 24);
    expect(t.scale).toBeCloseTo(0.5);
    expect(t.x).toBeCloseTo(24);
    expect(t.y).toBeCloseTo((800 - 200) / 2);
  });
  it("fits a tall diagram by height", () => {
    const t = fitTransform({ width: 400, height: 2000 }, { width: 1000, height: 1048 }, 24);
    expect(t.scale).toBeCloseTo(0.5);
  });
  it("does not blow a small image past maxScale", () => {
    expect(fitTransform({ width: 100, height: 100 }, { width: 1000, height: 1000 }, 24, 1).scale).toBe(1);
  });
  it("is safe on an empty size", () => {
    expect(fitTransform({ width: 0, height: 0 }, { width: 100, height: 100 })).toEqual({ scale: 1, x: 0, y: 0 });
  });
});

describe("zoomAroundCenter", () => {
  it("keeps the content point under the viewport centre", () => {
    const viewport = { width: 1000, height: 600 };
    const current = { scale: 0.5, x: 100, y: 50 };
    const next = zoomAroundCenter(current, viewport, 1);
    const before = { x: (500 - current.x) / current.scale, y: (300 - current.y) / current.scale };
    const after = { x: (500 - next.x) / next.scale, y: (300 - next.y) / next.scale };
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(next.scale).toBe(1);
  });
});

describe("diagramNaturalSize", () => {
  it("reads --dg-w and the viewBox ratio", () => {
    const size = diagramNaturalSize("1641px", "4 4 1641 431", { width: 1, height: 1 });
    expect(size.width).toBe(1641);
    expect(size.height).toBeCloseTo(431);
  });
  it("falls back when --dg-w is missing", () => {
    expect(diagramNaturalSize("", "0 0 10 10", { width: 300, height: 200 })).toEqual({ width: 300, height: 200 });
  });
});
