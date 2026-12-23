import { describe, expect, it } from "vitest";
import { dayKey, DAY_MS } from "@/features/progress/leitner";
import { emptyDay, emptyStore, type Store } from "@/features/progress/schema";
import { rewardOf } from "./reward";

const NOW = new Date(2026, 5, 15, 12).getTime();
const withDays = (days: Record<number, number>): Store => ({ ...emptyStore(), days: Object.fromEntries(Object.entries(days).map(([offset, cards]) => [dayKey(NOW - Number(offset) * DAY_MS), { ...emptyDay(), cards }])) });

describe("rewards", () => {
  it("Given three days in a row, When the first card of today is answered, Then the streak goes to four", () => {
    expect(rewardOf(withDays({ 1: 2, 2: 1, 3: 5 }), withDays({ 0: 1, 1: 2, 2: 1, 3: 5 }), NOW)).toEqual({ kind: "streak", days: 4 });
  });

  it("Given a missed day, When the first card of today is answered, Then the streak starts again at one", () => {
    expect(rewardOf(withDays({ 2: 4 }), withDays({ 0: 1, 2: 4 }), NOW)).toEqual({ kind: "streak", days: 1 });
  });

  it("Given two cards today, When the third is answered, Then the daily goal is reached, once", () => {
    expect(rewardOf(withDays({ 0: 2 }), withDays({ 0: 3 }), NOW)).toEqual({ kind: "goal", cards: 3 });
    expect(rewardOf(withDays({ 0: 1 }), withDays({ 0: 2 }), NOW)).toBeNull();
    expect(rewardOf(withDays({ 0: 3 }), withDays({ 0: 4 }), NOW)).toBeNull();
  });

  it("Given a write that is not study (a saved post), Then nothing", () => {
    expect(rewardOf(withDays({ 1: 1 }), { ...withDays({ 1: 1 }), saved: { "post:a": { at: NOW } } }, NOW)).toBeNull();
  });
});
