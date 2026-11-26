import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOGO_PATHS } from "./logo";

// Dấu SteelReed sống ở một chỗ (logo.tsx); các script vẽ ảnh tĩnh chép lại path, nên kiểm chúng không lệch nhau.
const script = (name: string) => readFileSync(join(__dirname, "../../../scripts", name), "utf8");

describe("SteelReed logo paths", () => {
  it.each(["build-brand-assets.mjs", "build-post-covers.mjs"])("%s draws the same mark as LogoMark", (name) => {
    const source = script(name);
    for (const d of LOGO_PATHS) expect(source).toContain(`"${d}"`);
  });
});
