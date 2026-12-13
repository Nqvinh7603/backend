import { describe, expect, it } from "vitest";
import { optionOrder, questionTotal } from "./deck";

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

describe("questionTotal", () => {
  const card = (id: string) => ({ id });

  it("Given the filtered deck, Then the total is the number of questions in it (same number for home hero and interview header)", () => {
    expect(questionTotal([card("a"), card("b"), card("c")])).toBe(3);
  });

  it("Given a question listed twice, Then it is counted once", () => {
    expect(questionTotal([card("a"), card("a"), card("b")])).toBe(2);
  });

  it("Given an empty deck (everything hidden), Then the total is 0", () => {
    expect(questionTotal([])).toBe(0);
  });
});
