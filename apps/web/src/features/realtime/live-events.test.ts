import { describe, expect, it } from "vitest";
import { reconnectDelay } from "./live-events";

describe("reconnectDelay", () => {
  it("doubles from 1 s and stays within ±20 % jitter", () => {
    expect(reconnectDelay(0, () => 0.5)).toBe(1000);
    expect(reconnectDelay(3, () => 0.5)).toBe(8000);
    expect(reconnectDelay(0, () => 0)).toBe(800);
    expect(reconnectDelay(0, () => 1)).toBe(1200);
  });

  it("never waits more than 5 minutes (+20 %), however many failures", () => {
    expect(reconnectDelay(50, () => 0.5)).toBe(300_000);
    expect(reconnectDelay(1000, () => 1)).toBe(360_000);
  });
});
