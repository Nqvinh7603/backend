import { describe, expect, it } from "vitest";
import { barWidth, formatClock, formatDuration, historySeries, insertedChars, isResultId, levelLabel, pointsToNext, questionLevelLabel, resultPath, secondsUntil, sharePath, timeFraction, toLevel, waitUntil } from "./scoring";
import { levelTestStrings } from "./strings";

describe("level test display", () => {
  it("Given level keys from the API (lower or upper case), Then one English label in both languages", () => {
    expect(levelLabel("middle")).toBe("Middle");
    expect(toLevel("SENIOR")).toBe("senior");
    expect(toLevel("mid")).toBeNull();
    expect(questionLevelLabel("mid")).toBe("Middle");
  });

  it("Given a score, Then the points missing to the next level (thresholds 45 and 75), none for Senior", () => {
    expect(pointsToNext(0)).toEqual({ level: "middle", points: 45 });
    expect(pointsToNext(44)).toEqual({ level: "middle", points: 1 });
    expect(pointsToNext(45)).toEqual({ level: "senior", points: 30 });
    expect(pointsToNext(75)).toBeNull();
  });

  it("Given a deadline from the API and a skewed device clock, Then the seconds left follow the API's clock", () => {
    const deadline = "2026-12-09T10:01:00Z";
    const apiNow = Date.parse("2026-12-09T10:00:30Z");
    // Device clock 5 s ahead of the API: still 30 s left.
    expect(secondsUntil(deadline, apiNow + 5_000, 5_000)).toBe(30);
    expect(secondsUntil(deadline, apiNow + 31_000, 0)).toBeLessThanOrEqual(0);
    expect(secondsUntil(null, apiNow)).toBe(0);
    expect(timeFraction(30, 60)).toBe(0.5);
    expect(timeFraction(-3, 60)).toBe(0);
  });

  it("Given seconds, Then mm:ss clocks and h:mm:ss durations that never go negative", () => {
    expect(formatClock(60)).toBe("01:00");
    expect(formatClock(-5)).toBe("00:00");
    expect(formatDuration(1085)).toBe("18:05");
    expect(formatDuration(3725)).toBe("1:02:05");
  });

  it("Given editor changes, Then only insertions count, deletions are zero", () => {
    expect(insertedChars("abc", "abc" + "x".repeat(400))).toBe(400);
    expect(insertedChars("abcdef", "abc")).toBe(0);
  });

  it("Given an area percent, Then a bar width between 2 and 100", () => {
    expect(barWidth(0)).toBe(2);
    expect(barWidth(140)).toBe(100);
    expect(barWidth(Number.NaN)).toBe(2);
  });

  it("Given a result id, Then share links carry ?ref=leveltest&by=<id> for attribution and bad ids are rejected", () => {
    expect(isResultId("abc234xyz9kq")).toBe(true);
    expect(isResultId("../etc")).toBe(false);
    expect(resultPath("vi", "abc234xyz9kq")).toBe("/level-test/r/abc234xyz9kq/");
    expect(sharePath("en", "abc234xyz9kq")).toBe("/en/level-test/r/abc234xyz9kq/?ref=leveltest&by=abc234xyz9kq");
  });

  it("Given level history from the API, Then oldest first with a step per level", () => {
    const series = historySeries([
      { publicId: "b", finishedAt: "2026-12-15T00:00:00Z", level: "MIDDLE", score: 60, verified: true, tier: "PRO" },
      { publicId: "a", finishedAt: "2026-12-01T00:00:00Z", level: "JUNIOR", score: 30, verified: false, tier: "PRO" },
    ]);
    expect(series.map((point) => [point.publicId, point.level, point.step])).toEqual([
      ["a", "junior", 0],
      ["b", "middle", 1],
    ]);
  });

  it("Given eligibility, Then the next start date only when the tier limit applies", () => {
    expect(waitUntil({ canStart: true, nextStartAt: null }, 0)).toBeNull();
    expect(waitUntil({ canStart: false, nextStartAt: "2026-12-20T00:00:00Z" }, Date.parse("2026-12-09T00:00:00Z"))?.toISOString()).toBe("2026-12-20T00:00:00.000Z");
  });

  it("Given a result, Then the share headline and score line in both languages", () => {
    expect(levelTestStrings("vi").headline("Middle")).toBe("Mình đạt Middle Java backend");
    expect(levelTestStrings("en").codeLine(4, 5, 80)).toBe("Round 2: 4/5 tests, 80/100");
    expect(levelTestStrings("vi").warning(3, 3)).toContain("không được xác thực");
  });
});
