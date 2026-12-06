import { describe, expect, it } from "vitest";
import { joinedOn, readDay, shiftDay, timeRange, vnDay } from "./activity-format";

describe("vnDay", () => {
  it("Given 16:59:59Z and 17:00Z, When read in Vietnam, Then the day rolls over at 17:00Z (midnight +07)", () => {
    expect(vnDay(new Date("2026-12-05T16:59:59Z"))).toBe("2026-12-05");
    expect(vnDay(new Date("2026-12-05T17:00:00Z"))).toBe("2026-12-06");
  });
});

describe("readDay", () => {
  const today = "2026-12-06";

  it("Given no, malformed or impossible days, Then today", () => {
    expect(readDay(null, today)).toBe(today);
    expect(readDay("06-12-2026", today)).toBe(today);
    expect(readDay("2026-02-30", today)).toBe(today);
  });

  it("Given a future day, Then today; a past day stays", () => {
    expect(readDay("2026-12-07", today)).toBe(today);
    expect(readDay("2026-11-30", today)).toBe("2026-11-30");
  });
});

describe("shiftDay", () => {
  it("Given month and year ends, When shifted, Then calendar days", () => {
    expect(shiftDay("2026-12-01", -1)).toBe("2026-11-30");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("timeRange", () => {
  it("Given first and last times, Then Vietnam hours", () => {
    expect(timeRange("2026-12-06T01:05:00Z", "2026-12-06T14:30:00Z")).toBe("08:05–21:30");
    expect(timeRange("2026-12-06T01:05:00Z", "2026-12-06T01:05:00Z")).toBe("08:05");
    expect(timeRange(null, null)).toBe("—");
  });
});

describe("joinedOn", () => {
  it("Given an account created at 23:30 Vietnam time, Then it joined that Vietnam day, not the UTC one", () => {
    expect(joinedOn("2026-12-06T16:30:00Z", "2026-12-06")).toBe(true);
    expect(joinedOn("2026-12-06T17:30:00Z", "2026-12-06")).toBe(false);
  });
});
