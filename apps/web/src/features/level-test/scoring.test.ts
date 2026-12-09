import { describe, expect, it } from "vitest";
import { answeredCount, barWidth, finishBody, formatClock, isResultId, isTestLevel, levelLabel, pointsToNext, resultPath, secondsLeft, sharePath } from "./scoring";
import { levelTestStrings } from "./strings";

describe("level test display", () => {
  it("Given a level key, Then the English label in both languages; unknown keys are not levels", () => {
    expect(levelLabel("middle")).toBe("Middle");
    expect(isTestLevel("senior")).toBe(true);
    expect(isTestLevel("mid")).toBe(false);
  });

  it("Given a score, Then the points missing to the next level (thresholds 45 and 75), none for Senior", () => {
    expect(pointsToNext(0)).toEqual({ level: "middle", points: 45 });
    expect(pointsToNext(44)).toEqual({ level: "middle", points: 1 });
    expect(pointsToNext(45)).toEqual({ level: "senior", points: 30 });
    expect(pointsToNext(74)).toEqual({ level: "senior", points: 1 });
    expect(pointsToNext(75)).toBeNull();
  });

  it("Given seconds, Then a mm:ss soft clock that never goes negative", () => {
    expect(formatClock(900)).toBe("15:00");
    expect(formatClock(61.9)).toBe("01:01");
    expect(formatClock(-5)).toBe("00:00");
  });

  it("Given the start time, Then the seconds left of 15 minutes, negative past the end", () => {
    const start = "2026-12-09T10:00:00Z";
    expect(secondsLeft(start, 15, Date.parse("2026-12-09T10:05:00Z"))).toBe(600);
    expect(secondsLeft(start, 15, Date.parse("2026-12-09T10:16:00Z"))).toBe(-60);
    expect(secondsLeft("garbage", 15, 0)).toBe(900);
  });

  it("Given an area percent, Then a bar width between 2 and 100", () => {
    expect(barWidth(0)).toBe(2);
    expect(barWidth(67.4)).toBe(67);
    expect(barWidth(140)).toBe(100);
    expect(barWidth(Number.NaN)).toBe(2);
  });

  it("Given picks, Then skipped questions are sent as null and only real picks count as answered", () => {
    const items = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
    const picks = { a: 0, b: null, x: 2 };
    expect(answeredCount(picks, items)).toBe(1);
    expect(finishBody(items, picks, 321.6)).toEqual({ seconds: 322, answers: [{ slug: "a", pick: 0 }, { slug: "b", pick: null }, { slug: "c", pick: null }] });
  });

  it("Given a result id, Then share links carry ?ref=leveltest and bad ids are rejected", () => {
    expect(isResultId("abc234xyz9kq")).toBe(true);
    expect(isResultId("../etc")).toBe(false);
    expect(resultPath("vi", "abc234xyz9kq")).toBe("/level-test/r/abc234xyz9kq/");
    expect(sharePath("en", "abc234xyz9kq")).toBe("/en/level-test/r/abc234xyz9kq/?ref=leveltest");
  });

  it("Given a result, Then the share headline names the level and the score", () => {
    expect(levelTestStrings("vi").headline("Middle", 11, 15)).toBe("Mình đạt Middle Java backend — 11/15");
    expect(levelTestStrings("en").scoreLine(11, 15, 62)).toBe("11/15 right · 62/100 weighted by difficulty");
  });
});
