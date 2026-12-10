import { describe, expect, it } from "vitest";
import type { QuestionCard } from "@/features/interview/deck";
import { hasLittleProgress, starterMailDay, todayPlan } from "./today-plan-model";

const card = (slug: string): QuestionCard => ({ id: `kb-${slug}`, title: slug, level: "junior", access: "free", topic: "java-core", href: `/interview/java-core/${slug}/` });
const deck = ["a", "b", "c", "d", "e"].map(card);
const NOW = new Date(2026, 11, 9, 15, 0).getTime();
const YESTERDAY = NOW - 24 * 60 * 60 * 1000;

describe("today's 3 questions", () => {
  it("Given a new member with nothing learned, Then the first three questions of their level, none done", () => {
    expect(todayPlan(deck, undefined, NOW).map((item) => [item.card.id, item.isDone])).toEqual([
      ["kb-a", false],
      ["kb-b", false],
      ["kb-c", false],
    ]);
  });

  it("Given a card graded today, Then it keeps its place and is done; cards learned on earlier days make room", () => {
    const schedules = { "kb-a": { box: 1, due: NOW, at: YESTERDAY }, "kb-b": { box: 2, due: NOW, at: NOW - 60_000 } };
    expect(todayPlan(deck, schedules, NOW).map((item) => [item.card.id, item.isDone])).toEqual([
      ["kb-b", true],
      ["kb-c", false],
      ["kb-d", false],
    ]);
  });

  it("Given everything learned before today, Then an empty plan", () => {
    const schedules = Object.fromEntries(deck.map((item) => [item.id, { box: 1, due: NOW, at: YESTERDAY }]));
    expect(todayPlan(deck, schedules, NOW)).toEqual([]);
  });

  it("Little progress means fewer than 10 interview questions learned (other cards do not count)", () => {
    const nine = Object.fromEntries(Array.from({ length: 9 }, (_, index) => [`kb-q${index}`, { box: 1, due: 1 }]));
    expect(hasLittleProgress(undefined)).toBe(true);
    expect(hasLittleProgress({ ...nine, "vocab-x": { box: 1, due: 1 } })).toBe(true);
    expect(hasLittleProgress({ ...nine, "kb-q9": { box: 1, due: 1 } })).toBe(false);
  });
});

describe("Day-1 / Day-3 email links", () => {
  it("Given ?ref from the starter emails, Then the day; any other ref, Then null", () => {
    expect(starterMailDay("email-day1")).toBe("day1");
    expect(starterMailDay("email-day3")).toBe("day3");
    expect(starterMailDay("email-reengage")).toBeNull();
    expect(starterMailDay(null)).toBeNull();
  });
});
