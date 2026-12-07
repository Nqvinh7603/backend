import { describe, expect, it } from "vitest";
import { formatCountdown, furtherStage, planDetail, remainingMs, shouldAutoCreate } from "./checkout-flow";
import type { ProOrder, ProStatus } from "./types";

const plans = [{ code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 79000, months: 3 }];
const base: Pick<ProStatus, "paymentsEnabled" | "bypass" | "lifetime" | "order" | "plans"> = { paymentsEnabled: true, bypass: false, order: null, plans };
const order = (status: ProOrder["status"]) => ({ code: "SRABCDE", plan: "PRO_3M", amountVnd: 79000, months: 3, status, createdAt: "", expiresAt: "" }) as ProOrder;

describe("shouldAutoCreate", () => {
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
