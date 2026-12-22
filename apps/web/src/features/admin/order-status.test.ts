import { describe, expect, it } from "vitest";
import { amountGap, browsingNote, intentStageLabel, isReplaced, nudgeState, orderStatusView, ordersCsv, ordersSummary, orderTabCounts, reminderNote, shortVnTime, showsIntent, timelineLabel, transferReason } from "./order-status";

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

  it("ordersSummary lists paid (with revenue when known), waiting and claimed", () => {
    expect(ordersSummary({ paid: 3, pending: 16, claimed: 1 }, "vi")).toBe("Đã trả: 3 · Đang chờ: 16 · Báo đã chuyển: 1");
    expect(ordersSummary({ paid: 2, revenueVnd: 278000, pending: 0, claimed: 0 }, "vi")).toBe("Đã trả: 2 (278.000đ) · Đang chờ: 0 · Báo đã chuyển: 0");
    expect(ordersSummary({ paid: 1000, pending: 0, claimed: 0 }, "en", (value) => value.toLocaleString("en"))).toBe("Paid: 1,000 · Waiting: 0 · Marked as paid: 0");
  });
});

describe("orders tabs, transfers, timeline, CSV", () => {
  it("Cần xử lý counts claimed orders, waiting requests and unmatched transfers", () => {
    expect(orderTabCounts({ paid: 5, pending: 3, claimed: 1, requests: 2, unmatched: 4 })).toEqual({ action: 7, CONFIRMED: 5, PENDING: 3 });
    expect(orderTabCounts({ paid: 0, pending: 0, claimed: 0 })).toEqual({ action: 0, CONFIRMED: 0, PENDING: 0 });
    expect(orderTabCounts(undefined)).toEqual({});
  });

  it("amountGap is positive for overpay, negative for underpay, 0 when exact", () => {
    expect(amountGap(80000, 79000)).toBe(1000);
    expect(amountGap(70000, 79000)).toBe(-9000);
    expect(amountGap(79000, 79000)).toBe(0);
  });

  it("labels transfer reasons and timeline kinds; unknown kinds stay readable", () => {
    expect(transferReason("AMOUNT", "vi")).toBe("Lệch số tiền");
    expect(transferReason("AMOUNT", "vi", "LATE:20")).toBe("Trả sau khi đơn hết hạn 20 ngày");
    expect(transferReason("AMOUNT", "en", "CREDIT_USED:SRABCDE")).toBe("The 7-day credit was used on order SRABCDE");
    expect(transferReason("AMOUNT", "en", "VOUCHER_USED:TET")).toBe("Code TET was used on another paid order");
    expect(timelineLabel("funnel.checkout_copied", "vi")).toBe("Chép thông tin");
    expect(timelineLabel("audit.something.new", "en")).toBe("audit.something.new");
  });

  it("CSV escapes commas, quotes and formula starts, and keeps Vietnamese for Excel", () => {
    const user = { id: 1, email: "a@b.com", name: "Nguyễn, \"Ba\"", rank: 0 };
    const csv = ordersCsv([{ id: 1, code: "SRABCDE", user, plan: "PRO_3M", amountVnd: 39000, regularPriceVnd: 79000, months: 3, status: "CONFIRMED", createdAt: "2026-12-08T01:00:00Z", expiresAt: "", voucherCode: "=RAMAT", cancelReason: null, confirmedAt: "2026-12-08T01:05:00Z", providerRef: "sepay:1" }]);
    const [header, row] = csv.replace("﻿", "").split("\r\n");
    expect(csv.startsWith("﻿")).toBe(true);
    expect(header).toBe("code,email,name,plan,amount_vnd,regular_vnd,status,cancel_reason,voucher,created_at,confirmed_at,provider_ref");
    expect(row).toBe('SRABCDE,a@b.com,"Nguyễn, ""Ba""",PRO_3M,39000,79000,CONFIRMED,,"\'=RAMAT",2026-12-08T01:00:00Z,2026-12-08T01:05:00Z,sepay:1');
  });
});

describe("intent stage (checkout creates the order on open)", () => {
  it("given each stage, when labelled, then vi and en read the furthest step", () => {
    expect(intentStageLabel("OPENED", "vi")).toBe("Chỉ mở trang");
    expect(intentStageLabel("QR", "vi")).toBe("Đã xem QR");
    expect(intentStageLabel("COPIED", "vi")).toBe("Đã sao chép nội dung CK");
    expect(intentStageLabel("CLAIMED", "vi")).toBe("Báo đã chuyển");
    expect(intentStageLabel("COPIED", "en")).toBe("Copied the transfer details");
    expect(intentStageLabel(undefined, "vi")).toBe("");
  });

  it("given OPENED, when deciding the Nhắc đơn button, then it is disabled with the reason; QR is enough to enable it", () => {
    expect(nudgeState({ intentStage: "OPENED" }, "vi")).toEqual({ enabled: false, reason: "Chỉ mở trang, chưa có ý định trả." });
    expect(nudgeState({ intentStage: "QR" }, "vi")).toEqual({ enabled: true });
    expect(nudgeState({ intentStage: null }, "en").enabled).toBe(false);
  });

  it("given COPIED or CLAIMED, when not nudged yet, then the button is enabled; once nudged it is disabled without a reason", () => {
    expect(nudgeState({ intentStage: "COPIED" }, "vi")).toEqual({ enabled: true });
    expect(nudgeState({ intentStage: "CLAIMED" }, "en")).toEqual({ enabled: true });
    expect(nudgeState({ intentStage: "COPIED", nudgedAt: "2026-12-11T03:00:00Z" }, "vi")).toEqual({ enabled: false });
    expect(showsIntent("QR")).toBe(false);
    expect(showsIntent("COPIED")).toBe(true);
  });

  it("given pending orders without intent, when summarised, then they show as a muted extra, not in Đang chờ", () => {
    expect(browsingNote({ pendingBrowsing: 5 }, "vi")).toBe("(+5 đơn chỉ mở trang / xem QR)");
    expect(browsingNote({ pendingBrowsing: 1 }, "en")).toBe("(+1 order only opened / saw the QR)");
    expect(browsingNote({ pendingBrowsing: 0 }, "vi")).toBe("");
    expect(browsingNote({}, "vi")).toBe("");
    expect(orderTabCounts({ paid: 0, pending: 2, claimed: 0, pendingBrowsing: 9 }).PENDING).toBe(2);
  });
});

describe("automatic reminder note", () => {
  it("Given reminders sent and orders paid after them, Then one line with both numbers", () => {
    expect(reminderNote({ remindersSent: 12, paidAfterReminder: 3 }, "vi")).toBe("Nhắc tự động: 12 email · 3 đơn trả trong 24 giờ sau nhắc");
    expect(reminderNote({ remindersSent: 1, paidAfterReminder: 0 }, "en")).toBe("Automatic reminders: 1 email · 0 orders paid within 24 hours after one");
  });

  it("Given no reminder yet or an old API, Then nothing", () => {
    expect(reminderNote({ remindersSent: 0, paidAfterReminder: 0 }, "vi")).toBe("");
    expect(reminderNote({}, "vi")).toBe("");
  });
});
