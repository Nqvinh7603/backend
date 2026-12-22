import { describe, expect, it } from "vitest";
import { canFadePage } from "./page-fade-engine";

describe("page fade per engine", () => {
  it("given WebKit, when changing section, then swaps at once (the snapshot freezes Safari)", () => {
    expect(canFadePage("Apple Computer, Inc.")).toBe(false);
  });

  it("given Chromium, Firefox or the server, when changing section, then keeps the cross-fade", () => {
    expect(canFadePage("Google Inc.")).toBe(true);
    expect(canFadePage("")).toBe(true);
    expect(canFadePage(undefined)).toBe(true);
  });
});
