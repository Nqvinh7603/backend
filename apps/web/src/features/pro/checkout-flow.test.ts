import { describe, expect, it } from "vitest";
import { CLAIM_DELAY_MS, claimWaitMs, formatCountdown, furtherStage, planDetail, remainingMs, shouldAutoCreate, shouldRepriceForVoucher, waitSeconds, proEndAfter, isPaidNow, needsManualCreate, payView } from "./checkout-flow";
import type { ProOrder, ProStatus } from "./types";

describe("isPaidNow (màn Pro đã mở)", () => {
  const pending = { code: "SRABCDE", plan: "PRO_3M", amountVnd: 79000, months: 3, status: "PENDING", createdAt: "", expiresAt: "" } as ProOrder;
  const pro = { source: "PAYMENT" as const, expiresAt: "2026-12-20T17:00:00Z" };
  it("given a Pro member renewing, when the page loads with their open order, then the QR stays (not paid yet)", () => {
    expect(isPaidNow(true, { order: pending, entitlement: pro })).toBe(false);
  });
  it("given the order seen open is confirmed, when Pro is there, then the success screen shows", () => {
    expect(isPaidNow(true, { order: null, entitlement: pro })).toBe(true);
    expect(isPaidNow(true, { order: { ...pending, status: "CONFIRMED" }, entitlement: pro })).toBe(true);
  });
  it("given no order was seen open, then never", () => {
    expect(isPaidNow(false, { order: null, entitlement: pro })).toBe(false);
    expect(isPaidNow(true, { order: null, entitlement: null })).toBe(false);
  });
});

describe("proEndAfter (Pro hiện tới X → sau khi mua tới Y)", () => {
  const now = Date.parse("2026-12-08T05:00:00Z");
  it("given Pro still running, then the plan is added on top of its end", () => {
    expect(proEndAfter("2026-12-18T17:00:00Z", now, 3)).toBe("2027-03-18T17:00:00.000Z");
  });
  it("given no Pro or an expired one, then it counts from now", () => {
    expect(proEndAfter(null, now, 1)).toBe("2027-01-08T05:00:00.000Z");
    expect(proEndAfter("2026-12-01T00:00:00Z", now, 1)).toBe("2027-01-08T05:00:00.000Z");
  });
  it("given a day plan, then days are added, not months", () => {
    expect(proEndAfter(null, now, 0, 7)).toBe("2026-12-15T05:00:00.000Z");
  });
});

const plans = [{ code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 79000, months: 3 }];
const base: Pick<ProStatus, "paymentsEnabled" | "bypass" | "lifetime" | "order" | "plans"> = { paymentsEnabled: true, bypass: false, order: null, plans };
const order = (status: ProOrder["status"]) => ({ code: "SRABCDE", plan: "PRO_3M", amountVnd: 79000, months: 3, status, createdAt: "", expiresAt: "" }) as ProOrder;

describe("link quà (?gift=)", () => {
  const now = Date.parse("2026-12-22T16:00:00+07:00");
  const free = { paymentsEnabled: true, bypass: false, lifetime: false, order: null, entitlement: null, plans: [{ code: "PRO_3M" }] } as unknown as Parameters<typeof shouldAutoCreate>[0];
  it("Given người chưa có Pro mở link quà, When trang tải, Then không tự tạo đơn", () => {
    expect(shouldAutoCreate(free, "PRO_3M", false, false, now, true)).toBe(false);
    expect(needsManualCreate(free, false, now, true)).toBe(true);
  });
  it("Given không có mã quà, When trang tải, Then vẫn tự tạo đơn như cũ", () => {
    expect(shouldAutoCreate(free, "PRO_3M", false, false, now)).toBe(true);
  });
  it("Given link có cả ?plan=, When trang tải, Then tạo đơn gói đã chọn", () => {
    expect(shouldAutoCreate(free, "PRO_3M", false, true, now, true)).toBe(true);
  });
});

describe("shouldAutoCreate", () => {
  it("Given a member whose Pro is still active, When they open the Pro page, Then no order is created (renew by hand)", () => {
    const now = Date.parse("2026-12-11T09:00:00Z");
    const active = { ...base, entitlement: { source: "PAYMENT" as const, expiresAt: "2027-03-11T09:00:00Z" } };
    expect(shouldAutoCreate(active, "PRO_3M", false, false, now)).toBe(false);
    expect(shouldAutoCreate(active, "PRO_3M", false, true, now)).toBe(true);
    const expired = { ...base, entitlement: { source: "PAYMENT" as const, expiresAt: "2026-12-01T00:00:00Z" } };
    expect(shouldAutoCreate(expired, "PRO_3M", false, false, now)).toBe(true);
  });

  it("Given gifted Pro and a Max plan preselected, When there is no ?plan= link, Then nothing is created either", () => {
    const now = Date.parse("2026-12-22T09:00:00Z");
    const gifted = { ...base, plans: [...plans, { ...plans[0], code: "MAX_1M", tier: "MAX" as const }], entitlement: { source: "INVITE" as const, expiresAt: "2026-12-29T09:00:00Z" } };
    expect(shouldAutoCreate(gifted, "MAX_1M", false, false, now)).toBe(false);
    expect(needsManualCreate(gifted, false, now)).toBe(true);
    expect(needsManualCreate(gifted, true, now)).toBe(false);
    expect(needsManualCreate({ entitlement: { source: "PAYMENT", expiresAt: null }, lifetime: true }, false, now)).toBe(false);
  });

  it("given a member with no open order, when the page loads, then the QR is created right away", () => {
    expect(shouldAutoCreate(base, "PRO_3M")).toBe(true);
  });
  it("given an open or claimed order, then it is reused, not created again", () => {
    expect(shouldAutoCreate({ ...base, order: order("PENDING") }, "PRO_3M")).toBe(false);
    expect(shouldAutoCreate({ ...base, order: order("PAID_CLAIMED") }, "PRO_3M")).toBe(false);
  });
  it("given an expired or cancelled order, then a fresh one is created", () => {
    expect(shouldAutoCreate({ ...base, order: order("EXPIRED") }, "PRO_3M")).toBe(true);
  });
  it("given payments closed, an admin, lifetime Pro or an unknown plan, then nothing is created", () => {
    expect(shouldAutoCreate({ ...base, paymentsEnabled: false }, "PRO_3M")).toBe(false);
    expect(shouldAutoCreate({ ...base, bypass: true }, "PRO_3M")).toBe(false);
    expect(shouldAutoCreate({ ...base, lifetime: true }, "PRO_3M")).toBe(false);
    expect(shouldAutoCreate(base, "PRO_99M")).toBe(false);
    expect(shouldAutoCreate(base, undefined)).toBe(false);
  });
});

describe("payView (never a skeleton that cannot finish)", () => {
  const view = (patch: Partial<Parameters<typeof payView>[0]>) => payView({ hasOpenOrder: false, isExpired: false, willAutoCreate: true, hasTried: false, isBusy: false, hasError: false, ...patch });
  it("Given an active-Pro member without ?plan=, Then the ready panel shows, also while their click creates the order", () => {
    expect(view({ willAutoCreate: false })).toBe("ready");
    expect(view({ willAutoCreate: false, hasTried: true, isBusy: true })).toBe("ready");
  });
  it("Given an order about to be created or being created by the page, Then the skeleton shows", () => {
    expect(view({})).toBe("loading");
    expect(view({ hasTried: true, isBusy: true })).toBe("loading");
  });
  it("Given order creation failed or its order was cancelled, Then the ready panel with a button, never the skeleton", () => {
    expect(view({ hasTried: true, hasError: true })).toBe("ready");
    expect(view({ hasTried: true })).toBe("ready");
  });
  it("Given an open order, Then the QR, or the expired panel once its time is up", () => {
    expect(view({ hasOpenOrder: true })).toBe("qr");
    expect(view({ hasOpenOrder: true, isExpired: true })).toBe("expired");
  });
});

describe("opening /me/pro?voucher=CODE (no throwaway order)", () => {
  it("given a voucher in the link still being checked, when the status loads, then no order is created yet", () => {
    expect(shouldAutoCreate(base, "PRO_3M", true)).toBe(false);
  });
  it("given the voucher check finished, then exactly one order is created (carrying the voucher if valid)", () => {
    expect(shouldAutoCreate(base, "PRO_3M", false)).toBe(true);
  });
  it("given no open order, when the voucher is valid, then the voucher check does not create one itself", () => {
    expect(shouldRepriceForVoucher(null)).toBe(false);
    expect(shouldRepriceForVoucher(order("EXPIRED"))).toBe(false);
  });
  it("given a pending order, when a voucher is applied, then it is repriced; a claimed order is not touched", () => {
    expect(shouldRepriceForVoucher(order("PENDING"))).toBe(true);
    expect(shouldRepriceForVoucher(order("PAID_CLAIMED"))).toBe(false);
  });
});

describe("checkout helpers", () => {
  it("stage only moves forward", () => {
    expect(furtherStage("plan", "qr")).toBe("qr");
    expect(furtherStage("copied", "qr")).toBe("copied");
    expect(furtherStage("copied", "claimed")).toBe("claimed");
  });
  it("plan detail fits the funnel detail format", () => {
    expect(planDetail("PRO_3M")).toBe("pro_3m");
    expect(planDetail("PRO LIFE!")).toBe("prolife");
  });
  it("countdown is hh:mm:ss and never negative", () => {
    const now = Date.parse("2026-12-07T10:00:00Z");
    expect(formatCountdown(remainingMs("2026-12-08T09:59:59Z", now))).toBe("23:59:59");
    expect(formatCountdown(remainingMs("2026-12-07T10:05:07Z", now))).toBe("00:05:07");
    expect(remainingMs("2026-12-07T09:00:00Z", now)).toBe(0);
    expect(remainingMs("not a date", now)).toBe(0);
  });
});

describe("claimWaitMs (the \"I've paid\" button stays locked 30 s after the QR shows)", () => {
  const created = "2026-12-08T03:00:00.000Z";
  const t0 = Date.parse(created);
  it("given a QR that just appeared, then the button waits the full 30 s and counts down", () => {
    expect(claimWaitMs(created, t0, t0)).toBe(CLAIM_DELAY_MS);
    expect(claimWaitMs(created, t0, t0 + 5_000)).toBe(25_000);
    expect(waitSeconds(claimWaitMs(created, t0, t0 + 5_000))).toBe(25);
    expect(waitSeconds(claimWaitMs(created, t0, t0 + 29_800))).toBe(1);
  });
  it("given 30 s have passed, then the button is enabled", () => {
    expect(claimWaitMs(created, t0, t0 + 30_000)).toBe(0);
    expect(claimWaitMs(created, t0, t0 + 90_000)).toBe(0);
  });
  it("given the page reopened for an order created more than 30 s ago, then it is enabled right away", () => {
    const reopened = t0 + 5 * 60_000;
    expect(claimWaitMs(created, reopened, reopened)).toBe(0);
  });
  it("given the order was created 20 s before the page opened, then only the remaining 10 s are waited", () => {
    const opened = t0 + 20_000;
    expect(claimWaitMs(created, opened, opened)).toBe(10_000);
  });
  it("given a device clock behind the server, then it never waits more than 30 s from when the QR showed here", () => {
    const shownAt = t0 - 3_600_000; // the phone is an hour behind
    expect(claimWaitMs(created, shownAt, shownAt)).toBe(CLAIM_DELAY_MS);
    expect(claimWaitMs(created, shownAt, shownAt + 30_000)).toBe(0);
  });
  it("given no or a broken createdAt, then it falls back to the time the QR showed on this page", () => {
    expect(claimWaitMs(undefined, t0, t0 + 10_000)).toBe(20_000);
    expect(claimWaitMs("nope", t0, t0 + 10_000)).toBe(20_000);
  });
});
