import { describe, expect, it } from "vitest";
import type { ProPlan, ProStatus } from "./types";
import { checkoutHref, preferredPlan, showsProBadge, trialPerDay, upsellState } from "./upsell";

describe("guest trial allowance (GET /api/pro/plans → trial)", () => {
  const allowance = { answersPerDay: 5, codePerDay: 2, mocksPerDay: 1, postsPerDay: 4 };
  it("Given the API's allowance, When a guest hits a Pro post or question, Then the paywall quotes those numbers", () => {
    expect(upsellState({ isSignedIn: false, status: null, kind: "posts", allowance })).toEqual({ kind: "guest", perDay: 4 });
    expect(trialPerDay("answers", allowance)).toBe(5);
    expect(trialPerDay("code", allowance)).toBe(2);
  });
  it("Given an older API without the allowance, Then the API's defaults are quoted", () => {
    expect(trialPerDay("posts", null)).toBe(3);
    expect(trialPerDay("mock", undefined)).toBe(1);
  });
});

const base: ProStatus = { tier: "MEMBER", bypass: false, plans: [], paymentsEnabled: true };
const trial = (remaining: number) => ({ answers: { used: 3 - remaining, limit: 3, remaining }, code: { used: 0, limit: 3, remaining: 3 }, mock: { used: 1, limit: 1, remaining: 0 }, resetAt: "2026-12-05T17:00:00Z" });

describe("upsellState", () => {
  it("Given a guest, When a Pro item is hit, Then invite to sign up for the daily trial", () => {
    expect(upsellState({ isSignedIn: false, status: null, kind: "answers" })).toEqual({ kind: "guest", perDay: 3 });
    expect(upsellState({ isSignedIn: false, status: null, kind: "mock" })).toEqual({ kind: "guest", perDay: 1 });
  });

  it("Given a Pro member or staff, Then no upsell", () => {
    expect(upsellState({ isSignedIn: true, status: { ...base, tier: "PRO" }, kind: "answers" })).toEqual({ kind: "pro" });
    expect(upsellState({ isSignedIn: true, status: { ...base, bypass: true }, kind: "code" })).toEqual({ kind: "pro" });
  });

  it("Given a member with trial uses left, Then show the remaining count", () => {
    expect(upsellState({ isSignedIn: true, status: { ...base, trial: trial(2) }, kind: "answers" })).toEqual({ kind: "trial", remaining: 2, limit: 3 });
  });

  it("Given a member whose trial of that kind is used up, Then the upsell with the reset time", () => {
    expect(upsellState({ isSignedIn: true, status: { ...base, trial: trial(0) }, kind: "answers" })).toEqual({ kind: "exhausted", limit: 3, resetAt: "2026-12-05T17:00:00Z" });
    expect(upsellState({ isSignedIn: true, status: { ...base, trial: trial(2) }, kind: "mock" })).toMatchObject({ kind: "exhausted", limit: 1 });
  });

  it("Given an older API without trial data or a status still loading, Then treat it as no trial left (never unlock on the client)", () => {
    expect(upsellState({ isSignedIn: true, status: base, kind: "code" })).toEqual({ kind: "exhausted", limit: 0 });
    expect(upsellState({ isSignedIn: true, status: null, kind: "code" })).toEqual({ kind: "exhausted", limit: 0 });
  });
});

describe("preferredPlan", () => {
  const plan3: ProPlan = { code: "PRO_3M", name: "3", priceVnd: 79000, months: 3, promo: { priceVnd: 49000, remaining: 12 } };
  const plan12: ProPlan = { code: "PRO_12M", name: "12", priceVnd: 199000, months: 12 };

  it("Given a promo with seats left, Then preselect that plan", () => {
    expect(preferredPlan([plan12, plan3])?.code).toBe("PRO_3M");
    expect(checkoutHref(plan3)).toBe("/me/pro/?plan=PRO_3M");
  });

  it("Given no promo, Then the cheapest per month", () => {
    const soldOut = { ...plan3, promo: { priceVnd: 49000, remaining: 0 } };
    expect(preferredPlan([soldOut, plan12])?.code).toBe("PRO_12M");
    expect(preferredPlan([])).toBeUndefined();
    expect(checkoutHref(undefined)).toBe("/me/pro/");
  });

  it("Given a lifetime plan (months is a placeholder 36), Then never preselected over a timed plan", () => {
    const soldOut = { ...plan3, promo: { priceVnd: 49000, remaining: 0 } };
    const life: ProPlan = { code: "PRO_LIFE", name: "Pro trọn đời", priceVnd: 299000, months: 36, lifetime: true };
    expect(preferredPlan([life, soldOut, plan12])?.code).toBe("PRO_12M");
    expect(preferredPlan([life])?.code).toBe("PRO_LIFE");
  });
});

describe("Pro / Pro Max badge on question rows", () => {
  it("given a Pro member, then pro questions show no badge but Max-only ones show the Pro Max badge", () => {
    const pro = { tier: "PRO" };
    expect(showsProBadge("pro", pro)).toBe(false);
    expect(showsProBadge("pro", pro, true)).toBe(true);
  });

  it("given a member who reads Max-only questions (Max, early paid Pro, staff), then no badge", () => {
    expect(showsProBadge("pro", { tier: "PRO", max: true }, true)).toBe(false);
    expect(showsProBadge("pro", { tier: "PRO", maxQuestions: true }, true)).toBe(false);
    expect(showsProBadge("pro", { tier: "PRO", bypass: true }, true)).toBe(false);
  });

  it("given a guest or free member, then both badges show; free questions never do", () => {
    expect(showsProBadge("pro", null, true)).toBe(true);
    expect(showsProBadge("pro", { tier: "MEMBER" })).toBe(true);
    expect(showsProBadge("free", null, true)).toBe(false);
  });
});
