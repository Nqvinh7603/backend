import { describe, expect, it } from "vitest";
import { doneCount, flowStatus, lastUnfinished } from "./progress";

const flows = [
  { id: "a", total: 5 },
  { id: "b", total: 7 },
  { id: "c", total: 4 },
];

describe("simulation progress", () => {
  it("Given no record or only step 1, Then the flow is not started", () => {
    expect(flowStatus(undefined, 5)).toBe("todo");
    expect(flowStatus({ step: 1, at: 1 }, 5)).toBe("todo");
  });

  it("Given a member stepped forward, Then it is in progress until the last step, then done", () => {
    expect(flowStatus({ step: 2, at: 1 }, 5)).toBe("doing");
    expect(flowStatus({ step: 5, at: 1 }, 5)).toBe("done");
    expect(flowStatus({ step: 9, at: 1 }, 5)).toBe("done");
  });

  it("Given several unfinished flows, When picking Continue, Then the most recent one wins and finished flows are skipped", () => {
    const sims = { a: { step: 3, at: 100 }, b: { step: 4, at: 300 }, c: { step: 4, at: 500 } };
    expect(lastUnfinished(flows, sims)).toEqual({ id: "b", step: 4 });
    expect(doneCount(flows, sims)).toBe(1);
  });

  it("Given nothing started, Then there is no Continue target", () => {
    expect(lastUnfinished(flows, undefined)).toBeNull();
    expect(lastUnfinished(flows, { a: { step: 5, at: 1 } })).toBeNull();
    expect(doneCount(flows, undefined)).toBe(0);
  });
});
