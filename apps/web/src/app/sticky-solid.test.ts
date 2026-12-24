import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Ở nền tối các token này trong suốt (globals.css): thanh dính chỉ có một trong số đó thì chữ cuộn phía dưới chồng lên chữ trên thanh
// (thanh tên file của Review PR, 24/12/2026). Thanh dính dùng nền đục: bg-card, bg-background, bg-popover hoặc bg-muted-solid.
const SEE_THROUGH = /\bbg-(?:muted|secondary|accent|item-hover|primary-light)(?![\w/-])/;
const SOLID = /\bbg-(?:card|background|popover|muted-solid)(?![\w-])/;

const root = join(process.cwd(), "src");
const components = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".tsx"));

describe("sticky bars", () => {
  it("given a dark page, when content scrolls under a sticky bar, then the bar hides it", () => {
    const sticky = components.flatMap((file) => [...readFileSync(join(root, file), "utf8").matchAll(/"([^"\n]*\bsticky\b[^"\n]*)"/g)].map((match) => ({ file, classes: match[1].replace(/\S+:\S+/g, "") })));
    expect(sticky.length).toBeGreaterThan(20);
    expect(sticky.filter(({ classes }) => SEE_THROUGH.test(classes) && !SOLID.test(classes)).map(({ file }) => file)).toEqual([]);
  });
});
