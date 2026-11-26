import { describe, expect, it } from "vitest";
import { pollDelay } from "./poll";

describe("pollDelay", () => {
  it("Given successive polls, When the delay grows, Then it starts fast and caps at 1.5 s", () => {
    expect(pollDelay(0)).toBe(400);
    expect(pollDelay(2)).toBe(700);
    expect(pollDelay(50)).toBe(1500);
  });
});
