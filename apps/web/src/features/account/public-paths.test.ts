import { describe, expect, it } from "vitest";
import { isGated } from "../access/gate";

// Link trong email bản tin phải mở được khi chưa đăng nhập: trang hủy nhận và ảnh (logo, bìa) trong public/email.
// Ai siết cổng thành viên (gate.ts, proxy.ts) cũng phải giữ hai đường này công khai.
describe("newsletter links stay public", () => {
  it("Given the unsubscribe page in either language, Then it is not gated", () => {
    expect(isGated("/unsubscribe/")).toBe(false);
    expect(isGated("/unsubscribe")).toBe(false);
  });
  it("Given email images, Then they are not gated", () => {
    expect(isGated("/email/logo@2x.png")).toBe(false);
    expect(isGated("/email/covers/kafka.jpg")).toBe(false);
  });
});
