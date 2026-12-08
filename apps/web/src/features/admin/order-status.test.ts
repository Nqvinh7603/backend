import { describe, expect, it } from "vitest";
import { isReplaced, orderStatusView, ordersSummary, shortVnTime } from "./order-status";

const now = Date.parse("2026-12-08T05:00:00Z"); // 12:00 giờ VN
type Status = "PENDING" | "PAID_CLAIMED" | "CONFIRMED" | "EXPIRED" | "CANCELLED";
const order = (status: Status, change: { cancelReason?: string | null; expiresAt?: string } = {}) => ({ status, cancelReason: null, expiresAt: "2026-12-09T07:05:00Z", ...change });

describe("orderStatusView", () => {
  it("given an order replaced at checkout, then it reads 'Đã thay', muted, not 'Đã huỷ'", () => {
    expect(orderStatusView(order("CANCELLED", { cancelReason: "replaced" }), "vi", now)).toMatchObject({ label: "Đã thay (đổi gói/mã)", muted: true });
    expect(orderStatusView(order("CANCELLED", { cancelReason: "replaced" }), "en", now).label).toBe("Replaced (plan/code change)");
  });

  it("given a real cancel, then it keeps 'Đã huỷ' with the reason as hint", () => {
    expect(orderStatusView(order("CANCELLED", { cancelReason: "cancelled by member" }), "vi", now)).toEqual({ label: "Đã huỷ", muted: false, hint: "Lý do: cancelled by member" });
    expect(orderStatusView(order("CANCELLED"), "vi", now)).toEqual({ label: "Đã huỷ", muted: false, hint: undefined });
  });

  it("given a pending order before expiry, then 'Chưa trả · hết hạn HH:mm dd/MM' in Vietnam time, muted", () => {
    expect(orderStatusView(order("PENDING"), "vi", now)).toMatchObject({ label: "Chưa trả · hết hạn 14:05 09/12", muted: true });
    expect(orderStatusView(order("PENDING"), "en", now).label).toBe("Unpaid · expires 14:05 09/12");
  });

  it("given a pending order past its expiry (not swept yet), then it reads expired", () => {
    expect(orderStatusView(order("PENDING", { expiresAt: "2026-12-08T04:59:59Z" }), "vi", now)).toEqual({ label: "Hết hạn", muted: true });
  });

  it("given claimed, confirmed or expired orders, then the usual labels", () => {
    expect(orderStatusView(order("PAID_CLAIMED"), "vi", now)).toEqual({ label: "Báo đã chuyển", muted: false });
    expect(orderStatusView(order("CONFIRMED"), "vi", now)).toEqual({ label: "Đã xác nhận", muted: false });
    expect(orderStatusView(order("EXPIRED"), "vi", now)).toEqual({ label: "Hết hạn", muted: true });
  });
});

describe("order status helpers", () => {
  it("isReplaced only for CANCELLED + replaced", () => {
    expect(isReplaced({ status: "CANCELLED", cancelReason: "replaced" })).toBe(true);
    expect(isReplaced({ status: "EXPIRED", cancelReason: "replaced" })).toBe(false);
    expect(isReplaced({ status: "CANCELLED", cancelReason: "duplicate" })).toBe(false);
  });

  it("shortVnTime pads and uses UTC+7", () => {
    expect(shortVnTime("2026-01-31T17:03:00Z")).toBe("00:03 01/02");
  });

  it("ordersSummary lists paid, waiting and claimed", () => {
    expect(ordersSummary({ paid: 3, pending: 16, claimed: 1 }, "vi")).toBe("Đã trả: 3 · Đang chờ: 16 · Báo đã chuyển: 1");
    expect(ordersSummary({ paid: 1000, pending: 0, claimed: 0 }, "en", (value) => value.toLocaleString("en"))).toBe("Paid: 1,000 · Waiting: 0 · Marked as paid: 0");
  });
});
