import { describe, expect, it } from "vitest";
import { badge, safeHref } from "./types";

describe("badge", () => {
  it.each([[0, ""], [1, "1"], [99, "99"], [100, "99+"]])("%i unread shows %j", (unread, text) => expect(badge(unread)).toBe(text));
});

describe("safeHref", () => {
  it.each([
    ["/me/pro/?plan=PRO_3M", "/me/pro/?plan=PRO_3M"],
    ["//evil.example", null],
    ["/\\evil.example", null],
    ["https://evil.example", null],
    ["javascript:alert(1)", null],
    [null, null],
  ])("%j opens %j", (href, expected) => expect(safeHref(href)).toBe(expected));
});
