import { describe, expect, it } from "vitest";
import type { InboxItem, PaymentOrder, ProRequest } from "@/features/api/client";
import { findRow, orderDiscount, orderTimeline, readRowParam, rowParam } from "./order-detail-format";

const params = (value: string | null) => ({ get: (name: string) => (name === "row" ? value : null) });
const user = { id: 7, email: "a@example.com", rank: 0 };
const order = (change: Partial<PaymentOrder> = {}): PaymentOrder => ({ id: 3, code: "SRABC12", user, plan: "PRO_3M", amountVnd: 49000, months: 3, status: "PENDING", createdAt: "2026-12-01T01:00:00Z", expiresAt: "2026-12-02T01:00:00Z", ...change });
const request: ProRequest = { id: 3, user, status: "PENDING", createdAt: "2026-12-01T00:00:00Z" };

describe("readRowParam", () => {
  it("reads order and request refs", () => {
    expect(readRowParam(params("order-12"))).toEqual({ kind: "ORDER", id: 12 });
    expect(readRowParam(params("request-5"))).toEqual({ kind: "REQUEST", id: 5 });
  });

  it("ignores missing, zero and junk values", () => {
    for (const value of [null, "", "order-0", "order-", "member-3", "order-1.5", "order--2", "order-1234567890123456"]) expect(readRowParam(params(value))).toBeNull();
  });

  it("round-trips with rowParam", () => {
    const items: InboxItem[] = [
      { kind: "ORDER", pinned: false, order: order() },
      { kind: "REQUEST", pinned: true, request },
    ];
    for (const item of items) expect(findRow(items, readRowParam(params(rowParam(item))))).toBe(item);
  });
});

describe("findRow", () => {
  it("matches kind and id, since an order and a request may share an id", () => {
    const items: InboxItem[] = [
      { kind: "ORDER", pinned: false, order: order() },
      { kind: "REQUEST", pinned: false, request },
    ];
    expect(findRow(items, { kind: "REQUEST", id: 3 })).toBe(items[1]);
    expect(findRow(items, { kind: "ORDER", id: 4 })).toBeUndefined();
    expect(findRow(undefined, { kind: "ORDER", id: 3 })).toBeUndefined();
    expect(findRow(items, null)).toBeUndefined();
  });
});

describe("orderTimeline", () => {
  it("shows the payment deadline while the order is open", () => {
    expect(orderTimeline(order({ status: "PAID_CLAIMED", claimedAt: "2026-12-01T02:00:00Z" })).map((entry) => entry.moment)).toEqual(["created", "claimed", "expires"]);
    expect(orderTimeline(order({ status: "EXPIRED" })).map((entry) => entry.moment)).toEqual(["created", "expires"]);
  });

  it("drops the deadline and empty moments once the order is settled", () => {
    expect(orderTimeline(order({ status: "CONFIRMED", claimedAt: "2026-12-01T02:00:00Z", confirmedAt: "2026-12-01T03:00:00Z", cancelledAt: null }))).toEqual([
      { moment: "created", at: "2026-12-01T01:00:00Z" },
      { moment: "claimed", at: "2026-12-01T02:00:00Z" },
      { moment: "confirmed", at: "2026-12-01T03:00:00Z" },
    ]);
    expect(orderTimeline(order({ status: "CANCELLED", cancelledAt: "2026-12-01T04:00:00Z" })).map((entry) => entry.moment)).toEqual(["created", "cancelled"]);
  });
});

describe("orderDiscount", () => {
  it("is null without promo or voucher", () => {
    expect(orderDiscount(order())).toBeNull();
  });

  it("prefers the voucher and computes the saving from the regular price", () => {
    expect(orderDiscount(order({ voucherCode: "TET26", promo: true, regularPriceVnd: 59000 }))).toEqual({ kind: "voucher", code: "TET26", saved: 10000 });
  });

  it("reports a promo, with no saving when the regular price is missing or not higher", () => {
    expect(orderDiscount(order({ promo: true }))).toEqual({ kind: "promo", saved: 0 });
    expect(orderDiscount(order({ promo: true, regularPriceVnd: 49000 }))).toEqual({ kind: "promo", saved: 0 });
  });
});
