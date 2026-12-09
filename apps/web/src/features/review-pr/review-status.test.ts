import { describe, expect, it } from "vitest";
import { PASS_SCORE, reviewStatus } from "./review-status";

describe("Review PR row status", () => {
  it("given no submission, then todo; below the pass score, attempted; from it, done", () => {
    expect(reviewStatus({ attempts: 0, best: 0 })).toBe("todo");
    expect(reviewStatus({ attempts: 2, best: PASS_SCORE - 1 })).toBe("attempted");
    expect(reviewStatus({ attempts: 1, best: PASS_SCORE })).toBe("done");
  });
});
