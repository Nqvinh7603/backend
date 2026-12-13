import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearResourceCache, loadShared, readCached } from "./cached-resource";

describe("cached resource (tab lists on Bài tập)", () => {
  beforeEach(() => clearResourceCache());

  it("Given two lists asking at once, Then one request is made and both get the data", async () => {
    let resolve: (value: number) => void = () => {};
    const fetcher = vi.fn(() => new Promise<number>((r) => (resolve = r)));
    const first = loadShared("k", fetcher);
    const second = loadShared("k", fetcher);
    resolve(7);
    expect(await Promise.all([first, second])).toEqual([7, 7]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("Given a first load finished, When the tab is opened again, Then the data is there at once and a fresh load runs in the background", async () => {
    expect(readCached("k")).toBeUndefined();
    await loadShared("k", async () => 1);
    expect(readCached("k")).toBe(1);
    const fetcher = vi.fn(async () => 2);
    await loadShared("k", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(readCached("k")).toBe(2);
  });

  it("Given a background reload fails, Then the cached data is kept and the next call retries", async () => {
    await loadShared("k", async () => 1);
    await expect(loadShared("k", () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect(readCached("k")).toBe(1);
    expect(await loadShared("k", async () => 3)).toBe(3);
  });
});
