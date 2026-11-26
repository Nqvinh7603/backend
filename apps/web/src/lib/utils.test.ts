import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cn, TEXT_SIZES } from "./utils";

const css = fs.readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");

describe("thang chữ", () => {
  it("Given các --text-* trong globals.css, When so với TEXT_SIZES, Then khớp đủ hai chiều", () => {
    const tokens = [...css.matchAll(/^\s*--text-([a-z]+(?:-[a-z]+)*):/gm)].map((match) => match[1]).sort();
    expect(tokens).toEqual([...TEXT_SIZES].sort());
  });

  it("Given cỡ chữ riêng đi kèm màu chữ, When gộp class, Then giữ cả hai", () => {
    expect(cn("text-nav text-primary")).toBe("text-nav text-primary");
    expect(cn("text-meta", "text-muted-foreground")).toBe("text-meta text-muted-foreground");
    expect(cn("text-nav text-nav-foreground")).toBe("text-nav text-nav-foreground");
    expect(cn("text-title-sm text-foreground")).toBe("text-title-sm text-foreground");
  });

  it("Given thang SteelReed, When đọc token, Then chỉ bốn weight 400–700 và mọi cỡ ≥ 12px", () => {
    const weights = [...css.matchAll(/--text-[a-z-]+--font-weight:\s*(\d+)/g)].map((match) => Number(match[1]));
    expect(weights.every((weight) => [400, 500, 600, 700].includes(weight))).toBe(true);
    const sizes = [...css.matchAll(/^\s*--text-[a-z]+(?:-[a-z]+)*:\s*(\d+)px/gm)].map((match) => Number(match[1]));
    expect(sizes.length).toBe(TEXT_SIZES.length);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  });

  it("Given hai cỡ chữ, When gộp class, Then cỡ sau thắng", () => {
    // eslint-disable-next-line steelreed/no-arbitrary-text-size -- kiểm cn gộp cỡ viết tay với token
    expect(cn("text-[15px] text-ui")).toBe("text-ui");
    expect(cn("text-title-sm sm:text-title", "text-heading")).toBe("sm:text-title text-heading");
    expect(cn("text-item", "text-desc")).toBe("text-desc");
  });
});
