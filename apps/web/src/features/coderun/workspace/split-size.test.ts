import { describe, expect, it } from "vitest";
import { clampSplit, COLUMN_SPLIT, readSplit, splitFromKey, splitFromPointer, writeSplit, type SplitStorage } from "./split-size";

function memory(initial: Record<string, string> = {}): SplitStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => void (data[key] = value),
  };
}

const broken: SplitStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

describe("split sizes", () => {
  it("given nothing stored, when reading, then the default size is used", () => {
    expect(readSplit(memory(), "k", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.fallback);
  });

  it("given a stored size, when reading, then it comes back clamped to the bounds", () => {
    expect(readSplit(memory({ k: "50" }), "k", COLUMN_SPLIT)).toBe(50);
    expect(readSplit(memory({ k: "5" }), "k", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.min);
    expect(readSplit(memory({ k: "99" }), "k", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.max);
  });

  it("given garbage or blocked storage, when reading, then the default is used and nothing throws", () => {
    expect(readSplit(memory({ k: "wide" }), "k", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.fallback);
    expect(readSplit(memory({ k: "" }), "k", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.fallback);
    expect(readSplit(broken, "k", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.fallback);
    expect(readSplit(null, "k", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.fallback);
  });

  it("when writing, then the clamped value is stored and returned; blocked storage does not throw", () => {
    const store = memory();
    expect(writeSplit(store, "k", 80, COLUMN_SPLIT)).toBe(COLUMN_SPLIT.max);
    expect(store.data.k).toBe(String(COLUMN_SPLIT.max));
    expect(writeSplit(broken, "k", 40, COLUMN_SPLIT)).toBe(40);
    expect(readSplit(store, "k", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.max);
  });

  it("when dragging, then the pointer offset becomes a clamped percentage", () => {
    expect(splitFromPointer(500, 1000, COLUMN_SPLIT)).toBe(50);
    expect(splitFromPointer(10, 1000, COLUMN_SPLIT)).toBe(COLUMN_SPLIT.min);
    expect(splitFromPointer(100, 0, COLUMN_SPLIT)).toBe(COLUMN_SPLIT.fallback);
    expect(clampSplit(33.333, COLUMN_SPLIT)).toBe(33.3);
  });

  it("when pressing keys on the separator, then arrows step, Home/End go to the bounds and Enter resets", () => {
    expect(splitFromKey(40, "ArrowRight", false, "vertical", COLUMN_SPLIT)).toBe(42);
    expect(splitFromKey(40, "ArrowLeft", true, "vertical", COLUMN_SPLIT)).toBe(32);
    expect(splitFromKey(40, "ArrowDown", false, "horizontal", COLUMN_SPLIT)).toBe(42);
    expect(splitFromKey(40, "ArrowDown", false, "vertical", COLUMN_SPLIT)).toBeNull();
    expect(splitFromKey(40, "Home", false, "vertical", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.min);
    expect(splitFromKey(40, "End", false, "vertical", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.max);
    expect(splitFromKey(30, "Enter", false, "vertical", COLUMN_SPLIT)).toBe(COLUMN_SPLIT.fallback);
  });
});
