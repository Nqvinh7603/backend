import { describe, expect, it } from "vitest";
import { profileSummary } from "./summary";
import type { ProfileStats } from "./types";

const stats: ProfileStats = { streak: 2, longestStreak: 5, activeDaysWeek: 2, questionsLearned: 900, questionsWeek: 3, vocabLearned: 4, postsRead: ["a", "b", "x"], activity: [{ day: "2026-11-25", count: 3 }], lastActiveDay: "2026-11-25" };

describe("profile summary", () => {
  it("Given read posts, Then a stage is done only when all its posts are read, and counts stay inside the catalog", () => {
    const summary = profileSummary(stats, [{ id: "s1", title: "S1", posts: ["a", "b"] }, { id: "s2", title: "S2", posts: ["c"] }, { id: "empty", title: "E", posts: [] }], 120);
    expect(summary.stagesDone).toBe(1);
    expect(summary.stageTotal).toBe(2);
    expect(summary.postsRead).toBe(2);
    expect(summary.postTotal).toBe(3);
    expect(summary.questionsLearned).toBe(120);
    expect(summary.maxActivity).toBe(3);
  });
});
