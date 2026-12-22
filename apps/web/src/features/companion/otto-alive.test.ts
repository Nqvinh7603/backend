import { describe, expect, it } from "vitest";
import { between, canNudge, CHALLENGE_SEEN_KEY, hasNewChallenge, markAiNudged, markChallengeSeen, markNudged, nudgeLine, pickNudge } from "./companion";
import { gaze } from "./otto-life";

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

  it("given a question page with a ready AI card, when Otto speaks, then it suggests AI grading once per session, before the generic line", () => {
    const session = memory();
    expect(pickNudge(session, true)).toBe("ai");
    markAiNudged(session);
    expect(pickNudge(session, true)).toBeNull();
    expect(pickNudge(session, false)).toBeNull();
  });

  it("given the generic nudge was used elsewhere, when a ready AI card appears, then the AI suggestion still comes once", () => {
    const session = memory();
    markNudged(session);
    expect(pickNudge(session, false)).toBeNull();
    expect(pickNudge(session, true)).toBe("ai");
    expect(pickNudge(memory(), false)).toBe("generic");
    expect(pickNudge(blocked, true)).toBeNull();
    expect(pickNudge(undefined, true)).toBeNull();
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

describe("gaze", () => {
  it("given a far pointer, when it moves a little, then the eyes stay put, so there is nothing to repaint", () => {
    expect(gaze(-900, -400)).toBe("translate(-1.8px, -0.8px)");
    expect(gaze(-904, -401)).toBe(gaze(-900, -400));
  });

  it("given a pointer on or near Otto, when looking, then the eyes move less", () => {
    expect(gaze(0, 0)).toBe("translate(0.0px, 0.0px)");
    expect(gaze(120, 0)).toBe("translate(1.0px, 0.0px)");
  });
});
