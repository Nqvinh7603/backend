import { describe, expect, it } from "vitest";
import { cubicBezier, easeOut, staggerDelay, tweenAt, tweenNumber } from "./motion";

describe("easeOut", () => {
  it("starts at 0, ends at 1 and rises monotonically", () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    let previous = 0;
    for (let x = 0.05; x < 1; x += 0.05) {
      const value = easeOut(x);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it("is front-loaded like cubic-bezier(.2,.7,.2,1)", () => {
    expect(easeOut(0.25)).toBeGreaterThan(0.5);
    expect(easeOut(0.5)).toBeGreaterThan(0.8);
  });

  it("matches the identity for a linear curve", () => {
    const linear = cubicBezier(0.25, 0.25, 0.75, 0.75);
    expect(linear(0.3)).toBeCloseTo(0.3, 4);
  });
});

describe("staggerDelay", () => {
  it("steps 40 ms per item from the first", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBe(40);
    expect(staggerDelay(3)).toBe(120);
  });

  it("caps at the 8th item", () => {
    expect(staggerDelay(7)).toBe(280);
    expect(staggerDelay(8)).toBe(280);
    expect(staggerDelay(50)).toBe(280);
  });

  it("handles custom step and bad input", () => {
    expect(staggerDelay(2, 60, 3)).toBe(120);
    expect(staggerDelay(-1)).toBe(0);
    expect(staggerDelay(Number.NaN)).toBe(0);
  });
});

describe("tweenAt", () => {
  it("clamps to the ends", () => {
    expect(tweenAt(0, 80, -10, 600)).toBe(0);
    expect(tweenAt(0, 80, 600, 600)).toBe(80);
    expect(tweenAt(0, 80, 900, 600)).toBe(80);
    expect(tweenAt(5, 9, 10, 0)).toBe(9);
  });

  it("interpolates between the ends", () => {
    const mid = tweenAt(0, 100, 300, 600);
    expect(mid).toBeGreaterThan(50);
    expect(mid).toBeLessThan(100);
    expect(tweenAt(10, 0, 300, 600)).toBeLessThan(5);
  });
});

describe("tweenNumber", () => {
  function fakeFrames() {
    const queue: ((now: number) => void)[] = [];
    return {
      frame: (callback: (now: number) => void) => queue.push(callback),
      cancelFrame: () => queue.splice(0),
      run(now: number) {
        const next = queue.shift();
        next?.(now);
      },
      get size() {
        return queue.length;
      },
    };
  }

  it("reports values on each frame and lands exactly on the target", () => {
    const frames = fakeFrames();
    const values: number[] = [];
    let isDone = false;
    tweenNumber({ from: 0, to: 87, duration: 600, onUpdate: (value) => values.push(value), onDone: () => (isDone = true), frame: frames.frame, cancelFrame: frames.cancelFrame });
    frames.run(1000);
    frames.run(1300);
    frames.run(1700);
    expect(values[0]).toBe(0);
    expect(values[1]).toBeGreaterThan(40);
    expect(values.at(-1)).toBe(87);
    expect(isDone).toBe(true);
    expect(frames.size).toBe(0);
  });

  it("waits for the delay before moving", () => {
    const frames = fakeFrames();
    const values: number[] = [];
    tweenNumber({ from: 0, to: 10, duration: 100, delay: 200, onUpdate: (value) => values.push(value), frame: frames.frame, cancelFrame: frames.cancelFrame });
    frames.run(0);
    frames.run(150);
    expect(values).toEqual([0, 0]);
    frames.run(400);
    expect(values.at(-1)).toBe(10);
  });

  it("stops when cancelled", () => {
    const frames = fakeFrames();
    const values: number[] = [];
    const cancel = tweenNumber({ from: 0, to: 10, duration: 100, onUpdate: (value) => values.push(value), frame: frames.frame, cancelFrame: frames.cancelFrame });
    frames.run(0);
    cancel();
    frames.run(50);
    expect(values).toEqual([0]);
  });
});
