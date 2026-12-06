import { describe, expect, it } from "vitest";
import { formatReadCount, READ_COUNT_MIN, readCountLabel } from "./read-count";

describe("formatReadCount", () => {
  it("Given a total below the threshold, missing or invalid, Then nothing is shown (never 0)", () => {
    expect(READ_COUNT_MIN).toBe(50);
    for (const total of [undefined, 0, 1, 49, Number.NaN, -5]) {
      expect(formatReadCount(total, "vi")).toBeNull();
      expect(formatReadCount(total, "en")).toBeNull();
    }
  });

  it("Given a total from 50 to 999, Then the plain number", () => {
    expect(formatReadCount(50, "vi")).toBe("50");
    expect(formatReadCount(999, "en")).toBe("999");
  });

  it("Given thousands, Then one decimal below 10k with the locale's separator, whole numbers above", () => {
    expect(formatReadCount(1234, "vi")).toBe("1,2k");
    expect(formatReadCount(1234, "en")).toBe("1.2k");
    expect(formatReadCount(1000, "vi")).toBe("1k");
    expect(formatReadCount(9960, "en")).toBe("10k");
    expect(formatReadCount(12_345, "vi")).toBe("12k");
    expect(formatReadCount(999_499, "en")).toBe("999k");
  });

  it("Given millions, Then M with one decimal", () => {
    expect(formatReadCount(999_500, "en")).toBe("1M");
    expect(formatReadCount(1_520_000, "vi")).toBe("1,5M");
    expect(formatReadCount(1_520_000, "en")).toBe("1.5M");
  });

  it("Given a total, Then the accessible label spells the full number", () => {
    expect(readCountLabel(1234, "vi")).toBe("1.234 lượt đọc");
    expect(readCountLabel(1234, "en")).toBe("1,234 reads");
  });
});
