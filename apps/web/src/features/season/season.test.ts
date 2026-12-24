import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./season.css", import.meta.url), "utf8");
const rule = (selector: string) => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.[\]]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";

// 24/12/2026: ông già Noel bay đè lên tên bài, bông tuyết rơi đè lên giá.
describe("đồ trang trí ngày lễ không che nội dung", () => {
  it("lớp rơi nằm sau chữ và thẻ, không bắt chuột", () => {
    expect(Number(rule(".season-fall").match(/z-index:\s*(-?\d+)/)?.[1])).toBeLessThan(0);
    expect(rule(".season-fall")).toContain("pointer-events: none");
  });

  it("lời chào chỉ dùng chỗ trống của thanh đầu trang", () => {
    expect(rule(".season-lane")).toMatch(/flex: 1 1 0/);
    expect(rule(".season-lane")).toMatch(/min-width: 0/);
    expect(rule(".season-tow")).toMatch(/overflow: hidden/);
  });
});
