import { describe, expect, it } from "vitest";
import { daysToTet, occasionOn, pieces, vnDate } from "./occasions";

describe("which occasion a Vietnam date falls on", () => {
  it.each([
    ["2026-12-20", "noel"],
    ["2026-12-24", "noel"],
    ["2026-12-25", "noel"],
    ["2026-12-31", "new-year"],
    ["2027-01-01", "new-year"],
    ["2027-02-03", "tet"],
    ["2027-02-06", "tet"],
    ["2027-02-10", "tet"],
    ["2027-03-08", "women-day"],
    ["2027-04-30", "reunification"],
    ["2027-05-01", "reunification"],
    ["2027-09-02", "national-day"],
    ["2027-09-15", "mid-autumn"],
    ["2027-10-20", "vn-women-day"],
    ["2027-11-20", "teachers-day"],
    ["2028-01-26", "tet"],
    ["2029-02-13", "tet"],
  ])("given %s, then %s", (date, code) => {
    expect(occasionOn(date)?.code).toBe(code);
  });

  it.each(["2026-12-19", "2026-12-26", "2027-01-02", "2027-02-02", "2027-02-11", "2027-06-15", "2027-09-16", "2030-02-02"])("given an ordinary day %s, then nothing falls", (date) => {
    expect(occasionOn(date)).toBeNull();
  });
});

describe("the Vietnam date of a moment", () => {
  it("given 17:30 UTC on 24/12, then it is already 25/12 in Vietnam", () => {
    expect(vnDate(new Date("2026-12-24T17:30:00Z"))).toBe("2026-12-25");
  });
  it("given 16:59 UTC on 25/12, then it is still 25/12 in Vietnam", () => {
    expect(vnDate(new Date("2026-12-25T16:59:00Z"))).toBe("2026-12-25");
  });
});

describe("the falling pieces", () => {
  const noel = occasionOn("2026-12-24")!;
  it("given the same occasion and count, then the scene is the same every time (no randomness in render)", () => {
    expect(pieces(noel, 20)).toEqual(pieces(noel, 20));
  });
  it("given 24 pieces, then each starts inside the viewport width, is small and finishes within 14 seconds", () => {
    for (const piece of pieces(noel, 24)) {
      expect(piece.left).toBeGreaterThanOrEqual(0);
      expect(piece.left).toBeLessThanOrEqual(100);
      expect(piece.size).toBeLessThanOrEqual(22);
      expect(piece.fall + piece.delay).toBeLessThanOrEqual(14000);
      expect(noel.colors).toContain(piece.color);
    }
  });
});

describe("counting down to Tet", () => {
  it.each([
    ["2027-01-07", 30],
    ["2027-01-27", 10],
    ["2027-02-02", 4],
    ["2027-02-05", 1],
    ["2028-01-25", 1],
  ])("given %s, then %i days are left", (date, left) => {
    expect(daysToTet(date)).toBe(left);
  });
  it.each(["2026-12-24", "2027-01-06", "2027-02-06", "2027-02-07", "2027-06-01", "2030-01-20"])("given %s (too early, Tet itself, after it, or past the table), then there is no countdown", (date) => {
    expect(daysToTet(date)).toBeNull();
  });
  it("given every occasion, then it has a greeting in both languages and an outfit for Otto", () => {
    for (const date of ["2026-12-24", "2027-01-01", "2027-02-06", "2027-03-08", "2027-04-30", "2027-09-02", "2027-09-15", "2027-10-20", "2027-11-20"]) {
      const occasion = occasionOn(date)!;
      expect(occasion.greeting.vi.length).toBeGreaterThan(3);
      expect(occasion.greeting.en.length).toBeGreaterThan(3);
      expect(occasion.outfit).toBeTruthy();
    }
  });
});
