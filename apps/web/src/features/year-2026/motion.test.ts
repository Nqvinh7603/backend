import { describe, expect, it } from "vitest";
import { dragPose, flingFrames, REST } from "./fling";
import { flight, paperLeft, printLength, printStarts, sweep } from "./print-timeline";

const lastX = (frames: { transform: string }[]) => Number(/translate3d\((-?[\d.]+)px/.exec(frames.at(-1)!.transform)![1]);

describe("card fling", () => {
  it.each([["yes", 1], ["no", -1]] as const)("Given a button press for %s, Then the card leaves its column on that side within 0.7 s", (direction, sign) => {
    for (const width of [326, 432]) {
      const { frames, duration } = flingFrames(REST, { direction, vx: 0, vy: 0 }, width);
      expect(sign * lastX(frames)).toBeGreaterThan(width);
      expect(duration).toBeLessThanOrEqual(700);
      expect(frames.at(-1)!.opacity).toBe(0);
    }
  });

  it("Given a harder flick, Then the card is gone sooner", () => {
    const soft = flingFrames(REST, { direction: "yes", vx: 300, vy: 0 }, 358).duration;
    expect(flingFrames(REST, { direction: "yes", vx: 2400, vy: 0 }, 358).duration).toBeLessThan(soft);
  });

  it("Given a grip on the lower half, Then the card tilts the other way", () => {
    expect(dragPose(100, 0, 358, false).rotate).toBeGreaterThan(0);
    expect(dragPose(100, 0, 358, true).rotate).toBeLessThan(0);
  });
});

describe("print timeline", () => {
  it.each([2, 3, 8, 14])("Given %i rows, Then rows start in order and everything is out at the end, in under 9 s", (count) => {
    const starts = printStarts(count);
    const total = printLength(starts);
    const heights = starts.map(() => 40);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(paperLeft(0, starts, heights)).toBe(count * 40);
    expect(paperLeft(total, starts, heights)).toBe(0);
    expect(starts.every((start) => sweep(total, start) === 1 && flight(total, start) === 1)).toBe(true);
    expect(total).toBeLessThan(9000);
  });
});
