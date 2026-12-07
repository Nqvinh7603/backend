import { describe, expect, it } from "vitest";
import type { QuestionCard } from "@/features/interview/deck";
import { nextStep, pickSessionCards, sessionLevel, stepPosition } from "./session-plan";

const card = (id: string, topic: string, level: QuestionCard["level"], access: QuestionCard["access"] = "free"): QuestionCard => ({ id, title: id, level, access, topic, href: `/interview/${topic}/${id}/` });
const deck = [card("j1", "java", "junior"), card("j2", "java", "junior"), card("p1", "java", "junior", "pro"), card("j3", "sql", "junior"), card("m1", "spring", "mid"), card("m2", "spring", "mid"), card("j4", "redis", "junior")];

describe("first session", () => {
  it("Given no level chosen at /welcome, Then the session uses Junior; middle maps to mid", () => {
    expect(sessionLevel(null)).toBe("junior");
    expect(sessionLevel("middle")).toBe("mid");
    expect(sessionLevel("senior")).toBe("senior");
    expect(sessionLevel("nope")).toBe("junior");
  });

  it("Given a level, Then 3 free cards of that level, one per topic first, never a Pro card", () => {
    expect(pickSessionCards(deck, "junior").map((item) => item.id)).toEqual(["j1", "j3", "j4"]);
  });

  it("Given too few free cards of the level, Then it fills with same-level cards, then Junior ones", () => {
    expect(pickSessionCards(deck, "mid").map((item) => item.id)).toEqual(["m1", "m2", "j1"]);
    expect(pickSessionCards(deck, "senior").map((item) => item.id)).toEqual(["j1", "j2", "j3"]);
  });

  it("Steps go card 1..n, then the quiz when there is one, then done", () => {
    expect(nextStep({ kind: "card", index: 0 }, 3, true)).toEqual({ kind: "card", index: 1 });
    expect(nextStep({ kind: "card", index: 2 }, 3, true)).toEqual({ kind: "quiz" });
    expect(nextStep({ kind: "card", index: 2 }, 3, false)).toEqual({ kind: "done" });
    expect(nextStep({ kind: "quiz" }, 3, true)).toEqual({ kind: "done" });
    expect(stepPosition({ kind: "card", index: 1 }, 3, true)).toEqual({ current: 2, total: 4 });
    expect(stepPosition({ kind: "quiz" }, 3, true)).toEqual({ current: 4, total: 4 });
  });
});
