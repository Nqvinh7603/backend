import { describe, expect, it } from "vitest";
import { dayKey, DAY_MS } from "../progress/leitner";
import { emptyStore, type Store } from "../progress/schema";
import { overview, type OverviewCatalog } from "./overview";

const NOW = new Date(2026, 10, 25, 12).getTime();
const store = (patch: Partial<Store>): Store => ({ ...emptyStore(), ...patch });
const catalog: OverviewCatalog = {
  stages: [
    { id: "s1", title: "Stage 1", posts: ["a", "b", "c"] },
    { id: "s2", title: "Stage 2", posts: ["c", "d"] },
  ],
  questionTotal: 10,
  labs: [
    { slug: "l1", steps: 3 },
    { slug: "l2", steps: 2 },
    { slug: "l3", steps: 4 },
  ],
};

describe("progress overview", () => {
  it("Given a new user, When summarised, Then every number is zero and the 14-day strip is idle", () => {
    const result = overview(emptyStore(), catalog, NOW);
    expect(result.streak).toBe(0);
    expect(result.posts).toEqual({ read: 0, total: 4 });
    expect(result.questions).toEqual({ learned: 0, total: 10, due: 0 });
    expect(result.mock).toEqual({ count: 0, average: 0 });
    expect(result.labs).toEqual({ done: 0, doing: 0, total: 3 });
    expect(result.days).toHaveLength(14);
    expect(result.days.every((day) => !day.isActive)).toBe(true);
    expect(result.days[13].key).toBe(dayKey(NOW));
  });

  it("Given posts learned or read past 90%, When summarised, Then each stage counts them and shared posts count once overall", () => {
    const result = overview(store({ learned: { a: 1 }, reading: { c: { percent: 95, at: 1 }, b: { percent: 50, at: 1 } } }), catalog, NOW);
    expect(result.stages.map((stage) => [stage.read, stage.total])).toEqual([
      [2, 3],
      [1, 2],
    ]);
    expect(result.posts).toEqual({ read: 2, total: 4 });
  });

  it("Given interview cards, other cards and mock scores, When summarised, Then only current interview-question cards count (legacy ids awaiting migration do not) and due ones are counted", () => {
    const cards = { "kb-1": { box: 1, due: NOW - 1 }, "kb-2": { box: 2, due: NOW + DAY_MS }, "interview-legacy": { box: 1, due: 0 }, "post-x": { box: 1, due: 0 } };
    const result = overview(store({ cards, interview: { q1: { score: 4, at: 1 }, q2: { score: 3, at: 2 } } }), catalog, NOW);
    expect(result.questions).toEqual({ learned: 2, total: 10, due: 1 });
    expect(result.mock).toEqual({ count: 2, average: 3.5 });
  });

  it("Given lab steps, When summarised, Then finished and in-progress labs are told apart", () => {
    const result = overview(store({ labs: { l1: [0, 1, 2], l2: [0], unknown: [0] } }), catalog, NOW);
    expect(result.labs).toEqual({ done: 1, doing: 1, total: 3 });
  });

  it("Given activity today and yesterday, When summarised, Then the streak is 2 and today's counters are shown", () => {
    const days = { [dayKey(NOW)]: { cards: 3, topics: 1, code: 0, interviews: 2 }, [dayKey(NOW - DAY_MS)]: { cards: 1, topics: 0, code: 0 } };
    const result = overview(store({ days }), catalog, NOW);
    expect(result.streak).toBe(2);
    expect(result.today).toEqual({ cards: 3, topics: 1, interviews: 2 });
    expect(result.days.slice(-2).map((day) => day.isActive)).toEqual([true, true]);
  });
});
