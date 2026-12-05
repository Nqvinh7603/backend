import { describe, expect, it } from "vitest";
import { checklistView, shouldCelebrate, type OnboardingState } from "./onboarding";

const state = (patch: Partial<OnboardingState> = {}): OnboardingState => ({ visible: true, steps: { answer: false, code: false, simulation: false }, done: 0, total: 3, completed: false, ...patch });

describe("checklistView", () => {
  it("Given a new member with nothing done, Then all three steps are open and the first is next", () => {
    const view = checklistView(state(), { hasLearnedCard: false });
    expect(view).toMatchObject({ isShown: true, done: 0, total: 3, next: "answer", isComplete: false });
    expect(view.steps.map((step) => step.key)).toEqual(["answer", "code", "simulation"]);
  });

  it("Given a card learned on this device before the sync, Then step (a) is done right away", () => {
    const view = checklistView(state(), { hasLearnedCard: true });
    expect(view.done).toBe(1);
    expect(view.next).toBe("code");
  });

  it("Given steps done on the server, Then they count and the next open step follows", () => {
    const view = checklistView(state({ steps: { answer: true, code: false, simulation: true } }), { hasLearnedCard: false });
    expect(view.done).toBe(2);
    expect(view.next).toBe("code");
  });

  it("Given all steps done, Then complete, celebrated once", () => {
    const view = checklistView(state({ steps: { answer: true, code: true, simulation: true }, completed: true }), { hasLearnedCard: false });
    expect(view).toMatchObject({ isComplete: true, next: null, done: 3 });
    expect(shouldCelebrate(view, false)).toBe(true);
    expect(shouldCelebrate(view, true)).toBe(false);
  });

  it("Given a dismissed list, an expired week, an older API or no answer yet, Then nothing is shown", () => {
    expect(checklistView(state({ visible: false }), { hasLearnedCard: true }).isShown).toBe(false);
    expect(checklistView(null, { hasLearnedCard: false }).isShown).toBe(false);
    expect(shouldCelebrate(checklistView(state({ visible: false, completed: true }), { hasLearnedCard: false }), false)).toBe(false);
  });
});
