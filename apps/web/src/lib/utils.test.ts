import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cn, TEXT_SIZES } from "./utils";

const css = fs.readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");

describe("thang chữ", () => {
  it("Given các --text-* trong globals.css, When so với TEXT_SIZES, Then khớp đủ hai chiều", () => {
    const tokens = [...css.matchAll(/^\s*--text-([a-z]+):/gm)].map((match) => match[1]).sort();
    expect(tokens).toEqual([...TEXT_SIZES].sort());
  });

  it("Given cỡ chữ riêng đi kèm màu chữ, When gộp class, Then giữ cả hai", () => {
    expect(cn("text-nav text-primary")).toBe("text-nav text-primary");
    expect(cn("text-meta", "text-muted-foreground")).toBe("text-meta text-muted-foreground");
  });

  it("Given hai cỡ chữ, When gộp class, Then cỡ sau thắng", () => {
    expect(cn("text-[15px] text-ui")).toBe("text-ui");
    expect(cn("text-item", "text-desc")).toBe("text-desc");
  });
});
