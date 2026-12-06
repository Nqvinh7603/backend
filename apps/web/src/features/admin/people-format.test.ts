import { describe, expect, it } from "vitest";
import { formatDay, lastActiveDay } from "./people-format";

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
