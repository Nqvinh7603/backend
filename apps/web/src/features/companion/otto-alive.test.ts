import { describe, expect, it } from "vitest";
import { between, canNudge, CHALLENGE_SEEN_KEY, hasNewChallenge, markChallengeSeen, markNudged, nudgeLine } from "./companion";

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}
const blocked = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => undefined,
};

describe("nudge once per session", () => {
  it("given a fresh session, when nudged, then never again in that session", () => {
    const session = memory();
    expect(canNudge(session)).toBe(true);
    markNudged(session);
    expect(canNudge(session)).toBe(false);
  });

  it("given blocked or missing storage, when asked, then does not nudge (and never throws)", () => {
    expect(canNudge(blocked)).toBe(false);
    expect(canNudge(undefined)).toBe(false);
    expect(() => markNudged(blocked)).not.toThrow();
  });

  it("given a pick in [0, 1), when choosing a line, then covers the fixed lines and today's challenge", () => {
    const lines = ["a", "b"];
    expect(nudgeLine(lines, undefined, 0)).toBe("a");
    expect(nudgeLine(lines, undefined, 0.99)).toBe("b");
    expect(nudgeLine(lines, "challenge", 0.99)).toBe("challenge");
    expect(nudgeLine(lines, "challenge", 0.4)).toBe("b");
  });
});

describe("new challenge dot", () => {
  it("given today's challenge not yet seen, when the panel opens, then the dot goes until the next day", () => {
    const local = memory();
    expect(hasNewChallenge("2026-12-13", local)).toBe(true);
    markChallengeSeen("2026-12-13", local);
    expect(local.getItem(CHALLENGE_SEEN_KEY)).toBe("2026-12-13");
    expect(hasNewChallenge("2026-12-13", local)).toBe(false);
    expect(hasNewChallenge("2026-12-14", local)).toBe(true);
  });

  it("given no challenge or blocked storage, when asked, then no dot", () => {
    expect(hasNewChallenge(undefined, memory())).toBe(false);
    expect(hasNewChallenge("2026-12-13", blocked)).toBe(false);
  });
});

describe("between", () => {
  it("given rand at the ends, when picking a delay, then stays within the range", () => {
    expect(between(4000, 7000, 0)).toBe(4000);
    expect(between(4000, 7000, 0.999)).toBeLessThanOrEqual(7000);
    expect(between(12_000, 20_000, 0.5)).toBe(16_000);
  });
});
