import { describe, expect, it } from "vitest";
import { stripLocale } from "./strip-locale";

describe("stripLocale", () => {
  it("drops /en and the internal /vi prefix so server and browser render the same shell", () => {
    expect(stripLocale("/vi/login/")).toBe("/login/");
    expect(stripLocale("/en/login/")).toBe("/login/");
    expect(stripLocale("/login/")).toBe("/login/");
    expect(stripLocale("/vi")).toBe("/");
    expect(stripLocale("/video/")).toBe("/video/");
  });
});
