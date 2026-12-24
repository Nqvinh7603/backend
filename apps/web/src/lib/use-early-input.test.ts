import { describe, expect, it } from "vitest";
import { hasEarlyText } from "./use-early-input";

describe("hasEarlyText", () => {
  it("báo chữ gõ hay dán trước khi trang chạy", () => {
    expect(hasEarlyText("a@b.vn", "")).toBe(true);
    expect(hasEarlyText("Tuyển Java\nRedis", "")).toBe(true);
    expect(hasEarlyText("bản mới", "bản cũ")).toBe(true);
  });

  it("im lặng khi ô và state giống nhau, ô trống hay chỉ khác khoảng trắng", () => {
    expect(hasEarlyText("", "")).toBe(false);
    expect(hasEarlyText("   ", "")).toBe(false);
    expect(hasEarlyText("", "đã xoá")).toBe(false);
    expect(hasEarlyText("một\nhai", "một\r\nhai")).toBe(false);
    expect(hasEarlyText("a@b.vn", " a@b.vn ")).toBe(false);
  });
});
