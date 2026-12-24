import { describe, expect, it } from "vitest";
import { stripLocale, visiblePath } from "./strip-locale";

describe("stripLocale", () => {
  it("drops /en and the internal /vi prefix so server and browser render the same shell", () => {
    expect(stripLocale("/vi/login/")).toBe("/login/");
    expect(stripLocale("/en/login/")).toBe("/login/");
    expect(stripLocale("/login/")).toBe("/login/");
    expect(stripLocale("/vi")).toBe("/");
    expect(stripLocale("/video/")).toBe("/video/");
  });
});

describe("visiblePath", () => {
  it("Given the path the server sees and the one the browser sees, Then the same address-bar path", () => {
    expect([visiblePath("vi", "/vi/pro"), visiblePath("vi", "/pro/")]).toEqual(["/pro/", "/pro/"]);
    expect([visiblePath("en", "/en/pro"), visiblePath("en", "/en/pro/")]).toEqual(["/en/pro/", "/en/pro/"]);
    expect([visiblePath("vi", "/vi"), visiblePath("vi", "/")]).toEqual(["/", "/"]);
    expect([visiblePath("en", "/en"), visiblePath("en", "/en/")]).toEqual(["/en/", "/en/"]);
  });
});
