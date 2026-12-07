import { describe, expect, it } from "vitest";
import { formatDay, lastActiveDay, proKind } from "./people-format";

describe("lastActiveDay", () => {
  it("Given a sign-in and a study day, Then the later one", () => {
    expect(lastActiveDay({ lastLoginAt: "2026-12-01T08:00:00Z", lastActiveDay: "2026-12-04" })).toBe("2026-12-04");
    expect(lastActiveDay({ lastLoginAt: "2026-12-05T08:00:00Z", lastActiveDay: "2026-12-04" })).toBe("2026-12-05");
  });
  it("Given only one or neither, Then that one or null", () => {
    expect(lastActiveDay({ lastLoginAt: null, lastActiveDay: "2026-11-30" })).toBe("2026-11-30");
    expect(lastActiveDay({ lastLoginAt: "2026-11-02T00:00:00Z" })).toBe("2026-11-02");
    expect(lastActiveDay({})).toBeNull();
  });
});

describe("formatDay", () => {
  it("Given a plain date, Then that local day, not the day before", () => {
    expect(formatDay("en", "2026-12-05")).toBe("Dec 5, 2026");
  });
  it("Given nothing, Then null", () => {
    expect(formatDay("vi", null)).toBeNull();
  });
});

describe("proKind", () => {
  it("Given a live payment plus an admin extension running today, Then Paid", () => {
    expect(proKind({ source: "MANUAL", primarySource: "PAYMENT", paid: true })).toBe("paid");
  });
  it("Given gifted, referral or contribution Pro without a payment, Then that kind", () => {
    expect(proKind({ source: "REQUEST", primarySource: "MANUAL", paid: false })).toBe("gifted");
    expect(proKind({ source: "INVITE", primarySource: "INVITE", paid: false })).toBe("gifted");
    expect(proKind({ source: "REFERRAL", primarySource: "REFERRAL", paid: false })).toBe("referral");
    expect(proKind({ source: "CONTRIBUTION", primarySource: "CONTRIBUTION", paid: false })).toBe("contribution");
  });
  it("Given an older API without primarySource, Then the source running today decides", () => {
    expect(proKind({ source: "PAYMENT" })).toBe("paid");
    expect(proKind({ source: "REQUEST" })).toBe("gifted");
  });
});
