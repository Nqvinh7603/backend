import { describe, expect, it } from "vitest";
import { activityLevels, authMethods, grantState, isRowOpenClick, onboardingSteps, readUserParam } from "./person-detail-format";

const params = (value: string | null) => ({ get: (name: string) => (name === "user" ? value : null) });

describe("readUserParam", () => {
  it("reads a positive integer id", () => {
    expect(readUserParam(params("42"))).toBe(42);
  });

  it("ignores missing, zero, negative and junk values", () => {
    for (const value of [null, "", "0", "-3", "4.5", "abc", "1e3", "99999999999999999999"]) expect(readUserParam(params(value))).toBeNull();
  });
});

describe("activityLevels", () => {
  it("scales each day against the busiest day", () => {
    const levels = activityLevels([
      { day: "2026-12-01", count: 0 },
      { day: "2026-12-02", count: 1 },
      { day: "2026-12-03", count: 5 },
      { day: "2026-12-04", count: 9 },
    ]);
    expect(levels.map((day) => day.level)).toEqual([0, 1, 2, 3]);
  });

  it("keeps every day at 0 when nothing happened", () => {
    expect(activityLevels([{ day: "2026-12-01", count: 0 }]).map((day) => day.level)).toEqual([0]);
    expect(activityLevels([])).toEqual([]);
  });
});

describe("onboardingSteps", () => {
  it("lists the three steps in order, done or not", () => {
    expect(onboardingSteps({ answerAt: "2026-12-01T00:00:00Z", codeAt: null })).toEqual([
      { step: "answer", at: "2026-12-01T00:00:00Z" },
      { step: "code", at: null },
      { step: "simulation", at: null },
    ]);
    expect(onboardingSteps(null).every((step) => step.at === null)).toBe(true);
  });
});

describe("authMethods", () => {
  it("names Google and the password state", () => {
    expect(authMethods({ google: true, password: false, passwordVerified: false })).toEqual(["google"]);
    expect(authMethods({ google: true, password: true, passwordVerified: false })).toEqual(["google", "passwordUnverified"]);
    expect(authMethods({ google: false, password: true, passwordVerified: true })).toEqual(["password"]);
    expect(authMethods({ google: true, password: false, passwordVerified: false, github: "octocat" })).toEqual(["google", "github"]);
    expect(authMethods({ google: false, password: false, passwordVerified: false, github: null })).toEqual([]);
  });
});

describe("isRowOpenClick", () => {
  const row = { contains: (node: unknown) => node !== portal };
  const portal = { closest: () => null };
  const cell = { closest: () => null };
  const button = { closest: (selector: string) => (selector.includes("button") ? {} : null) };

  it("opens on a plain cell", () => {
    expect(isRowOpenClick(row, cell)).toBe(true);
  });

  it("does not open on controls inside the row or on portalled menus", () => {
    expect(isRowOpenClick(row, button)).toBe(false);
    expect(isRowOpenClick(row, portal)).toBe(false);
    expect(isRowOpenClick(row, null)).toBe(false);
  });
});

describe("grantState", () => {
  const now = Date.parse("2027-03-10T00:00:00Z");
  it("Given a live, a future, an ended and a revoked period, Then each state (revoked wins)", () => {
    expect(grantState({ active: true, startsAt: "2027-03-01T00:00:00Z", expiresAt: "2027-03-14T17:00:00Z" }, now)).toBe("live");
    expect(grantState({ active: false, startsAt: "2027-04-01T00:00:00Z", expiresAt: null }, now)).toBe("upcoming");
    expect(grantState({ active: false, startsAt: "2027-01-01T00:00:00Z", expiresAt: "2027-02-01T00:00:00Z" }, now)).toBe("ended");
    expect(grantState({ active: false, revokedAt: "2027-03-02T00:00:00Z", startsAt: "2027-03-01T00:00:00Z", expiresAt: null }, now)).toBe("revoked");
  });
});
