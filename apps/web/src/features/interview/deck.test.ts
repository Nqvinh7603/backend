import { describe, expect, it } from "vitest";
import { optionOrder } from "./deck";

describe("optionOrder", () => {
  it("Given a question id, Then it returns a permutation of the four options", () => {
    expect([...optionOrder("kb-hashmap")].sort()).toEqual([0, 1, 2, 3]);
  });

  it("Given the same id twice, Then the order is the same (server and browser agree)", () => {
    expect(optionOrder("kb-x")).toEqual(optionOrder("kb-x"));
  });

  it("Given many ids, Then the original first option lands in every position", () => {
    const positions = new Set(Array.from({ length: 40 }, (_, i) => optionOrder(`kb-${i}`).indexOf(0)));
    expect(positions.size).toBe(4);
  });
});
