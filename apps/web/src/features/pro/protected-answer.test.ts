import { describe, expect, it } from "vitest";
import { vietnamDate, watermarkTile } from "./protected-answer";

describe("watermark", () => {
  it("draws the viewer label in an SVG tile, escaped", () => {
    const tile = decodeURIComponent(watermarkTile('a<b>@x.vn · 2026-11-26'));
    expect(tile).toContain("a&#60;b&#62;@x.vn · 2026-11-26");
    expect(tile).not.toContain("<b>");
    expect(tile).toMatch(/fill-opacity="0\.\d+"/);
  });

  it("dates by Vietnam time (UTC+7)", () => {
    expect(vietnamDate(new Date("2026-11-26T18:30:00Z"))).toBe("2026-11-27");
    expect(vietnamDate(new Date("2026-11-26T16:30:00Z"))).toBe("2026-11-26");
  });
});
