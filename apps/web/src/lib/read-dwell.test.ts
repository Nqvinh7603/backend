import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { READ_DWELL_MS, watchReadDwell, type ReadDwellEnv } from "./read-dwell";

function fakeEnv(visible = true, webdriver = false) {
  const listeners = { visibilitychange: new Set<() => void>(), scroll: new Set<() => void>() };
  const env = {
    document: {
      visibilityState: visible ? "visible" : "hidden",
      addEventListener: (_: string, fn: () => void) => listeners.visibilitychange.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.visibilitychange.delete(fn),
    },
    window: {
      scrollY: 0,
      addEventListener: (_: string, fn: () => void) => listeners.scroll.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.scroll.delete(fn),
    },
    webdriver,
  } satisfies ReadDwellEnv;
  const setVisible = (value: boolean) => {
    env.document.visibilityState = value ? "visible" : "hidden";
    listeners.visibilitychange.forEach((fn) => fn());
  };
  const scrollTo = (y: number) => {
    env.window.scrollY = y;
    listeners.scroll.forEach((fn) => fn());
  };
  return { env, listeners, setVisible, scrollTo };
}

describe("watchReadDwell", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("given a visible tab, when open for 10 s, then reads once and detaches", () => {
    const { env, listeners } = fakeEnv();
    const onRead = vi.fn();
    watchReadDwell(env, onRead);
    vi.advanceTimersByTime(READ_DWELL_MS - 1);
    expect(onRead).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    vi.advanceTimersByTime(READ_DWELL_MS * 3);
    expect(onRead).toHaveBeenCalledTimes(1);
    expect(listeners.visibilitychange.size).toBe(0);
  });

  it("given the tab is hidden before 10 s, then the clock restarts when it is visible again", () => {
    const { env, setVisible } = fakeEnv();
    const onRead = vi.fn();
    watchReadDwell(env, onRead);
    vi.advanceTimersByTime(8_000);
    setVisible(false);
    vi.advanceTimersByTime(60_000);
    expect(onRead).not.toHaveBeenCalled();
    setVisible(true);
    vi.advanceTimersByTime(READ_DWELL_MS);
    expect(onRead).toHaveBeenCalledTimes(1);
  });

  it("given a page opened in a background tab, then nothing until it becomes visible", () => {
    const { env, setVisible } = fakeEnv(false);
    const onRead = vi.fn();
    watchReadDwell(env, onRead);
    vi.advanceTimersByTime(60_000);
    expect(onRead).not.toHaveBeenCalled();
    setVisible(true);
    vi.advanceTimersByTime(READ_DWELL_MS);
    expect(onRead).toHaveBeenCalledTimes(1);
  });

  it("given an automated browser, then never reads", () => {
    const { env } = fakeEnv(true, true);
    const onRead = vi.fn();
    watchReadDwell(env, onRead);
    vi.advanceTimersByTime(60_000);
    expect(onRead).not.toHaveBeenCalled();
  });

  it("given the page is left before 10 s, then cleanup cancels the read", () => {
    const { env } = fakeEnv();
    const onRead = vi.fn();
    const cleanup = watchReadDwell(env, onRead);
    vi.advanceTimersByTime(5_000);
    cleanup();
    vi.advanceTimersByTime(60_000);
    expect(onRead).not.toHaveBeenCalled();
  });

  it("scroll counts only when scrollPx is given (posts), not for dwell-only beacons (questions)", () => {
    const dwellOnly = fakeEnv();
    const questionRead = vi.fn();
    watchReadDwell(dwellOnly.env, questionRead);
    dwellOnly.scrollTo(5_000);
    expect(questionRead).not.toHaveBeenCalled();
    expect(dwellOnly.listeners.scroll.size).toBe(0);

    const withScroll = fakeEnv();
    const postRead = vi.fn();
    watchReadDwell(withScroll.env, postRead, { scrollPx: 600 });
    withScroll.scrollTo(300);
    expect(postRead).not.toHaveBeenCalled();
    withScroll.scrollTo(700);
    withScroll.scrollTo(900);
    expect(postRead).toHaveBeenCalledTimes(1);
  });
});
