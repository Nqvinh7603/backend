import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { currentLanguage, otherLanguage, resolveLanguage, setLanguage, t, translator, viKeys } from "../src/i18n";

describe("resolveLanguage", () => {
  it("Given vi or en in the setting, Then it wins over VS Code's display language", () => {
    expect(resolveLanguage("vi", "en")).toBe("vi");
    expect(resolveLanguage("en", "vi")).toBe("en");
  });

  it("Given auto (or nothing / junk), Then it follows VS Code's display language", () => {
    expect(resolveLanguage("auto", "vi")).toBe("vi");
    expect(resolveLanguage("auto", "vi-VN")).toBe("vi");
    expect(resolveLanguage(undefined, "en-US")).toBe("en");
    expect(resolveLanguage("auto", "zh-cn")).toBe("en");
    expect(resolveLanguage("fr", "VI")).toBe("vi");
  });

  it("otherLanguage flips vi and en", () => {
    expect(otherLanguage("vi")).toBe("en");
    expect(otherLanguage("en")).toBe("vi");
  });
});

describe("translator", () => {
  it("Given vi, Then the bundled Vietnamese string with arguments filled in", () => {
    expect(translator("vi")("Passed")).toBe("Đúng");
    expect(translator("vi")("Accepted: {0}/{1} tests passed", 3, 4)).toBe("Đạt: qua 3/4 test");
  });

  it("Given en or a missing key, Then the English key with arguments filled in", () => {
    expect(translator("en")("Accepted: {0}/{1} tests passed", 3, 4)).toBe("Accepted: 3/4 tests passed");
    expect(translator("vi")("No such key {0}", "x")).toBe("No such key x");
  });

  it("t follows the current language", () => {
    setLanguage("vi");
    expect(currentLanguage()).toBe("vi");
    expect(t("Passed")).toBe("Đúng");
    setLanguage("en");
    expect(t("Passed")).toBe("Passed");
  });
});

describe("Vietnamese bundle", () => {
  // Every literal t("…") in the sources must have a Vietnamese string, or Vietnamese users see English there.
  it("covers every runtime string used in src/", () => {
    const dir = join(__dirname, "..", "src");
    const used = new Set<string>();
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".ts"))) {
      const source = readFileSync(join(dir, file), "utf8");
      for (const match of source.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) used.add(JSON.parse(`"${match[1]}"`));
    }
    expect(used.size).toBeGreaterThan(40);
    const known = new Set(viKeys());
    expect([...used].filter((key) => !known.has(key))).toEqual([]);
  });
});
