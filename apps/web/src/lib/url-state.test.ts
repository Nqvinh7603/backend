import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { debounce } from "./debounce";
import { createSearchSession } from "./search-session";
import { patchSearch, readEnum, readPage } from "./url-state";

describe("debounce", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("Given a burst of calls, When the user pauses, Then fn runs once with the last arguments", () => {
    const fn = vi.fn();
    const run = debounce(fn, 220);
    for (const value of ["k", "ka", "kaf", "kafk", "kafka"]) {
      run(value);
      vi.advanceTimersByTime(40);
    }
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(220);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("kafka");
  });

  it("Given a pending call, When flushed, Then it runs now and not again later", () => {
    const fn = vi.fn();
    const run = debounce(fn, 220);
    run("a");
    expect(run.isPending()).toBe(true);
    run.flush();
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(run.isPending()).toBe(false);
  });

  it("Given a pending call, When cancelled, Then it never runs; flush with nothing pending is a no-op", () => {
    const fn = vi.fn();
    const run = debounce(fn, 220);
    run("a");
    run.cancel();
    run.flush();
    vi.advanceTimersByTime(500);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("search session", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const setup = (initial = "") => {
    const commits: [string, string][] = [];
    const session = createSearchSession({ initial, delay: 220, commit: (value, mode) => commits.push([value, mode]) });
    return { session, commits };
  };
  const typeFast = (session: ReturnType<typeof setup>["session"], word: string) => {
    for (let index = 1; index <= word.length; index++) {
      session.type(word.slice(0, index));
      vi.advanceTimersByTime(30);
    }
  };

  it("Given fast typing, When the user pauses, Then one commit runs per pause: push first, replace after", () => {
    const { session, commits } = setup();
    typeFast(session, "kafka");
    vi.advanceTimersByTime(220);
    typeFast(session, "kafka consumer");
    vi.advanceTimersByTime(220);
    expect(commits).toEqual([
      ["kafka", "push"],
      ["kafka consumer", "replace"],
    ]);
  });

  it("Given typing, When Enter is pressed, Then it commits at once and the pending debounce is dropped", () => {
    const { session, commits } = setup();
    typeFast(session, "redis");
    session.submit("redis");
    vi.advanceTimersByTime(500);
    expect(commits).toEqual([["redis", "push"]]);
  });

  it("Given a committed search, When cleared (Esc / ×), Then it commits empty at once and the next search pushes again", () => {
    const { session, commits } = setup("redis");
    session.clear();
    typeFast(session, "kafka");
    vi.advanceTimersByTime(220);
    expect(commits).toEqual([
      ["", "push"],
      ["kafka", "push"],
    ]);
  });

  it("Given only whitespace changes, Then nothing is committed", () => {
    const { session, commits } = setup("redis");
    session.type("redis ");
    vi.advanceTimersByTime(300);
    expect(commits).toEqual([]);
  });

  it("Given a pending commit, When the URL changes from outside (Back), Then the pending commit is dropped", () => {
    const { session, commits } = setup("redis");
    session.type("redis cl");
    session.sync("");
    vi.advanceTimersByTime(500);
    expect(commits).toEqual([]);
    expect(session.committed()).toBe("");
  });

  it("Given its own commit echoed back by the URL, Then sync keeps the burst (next pause replaces)", () => {
    const { session, commits } = setup();
    typeFast(session, "jvm");
    vi.advanceTimersByTime(220);
    session.sync("jvm");
    typeFast(session, "jvm gc");
    vi.advanceTimersByTime(220);
    expect(commits).toEqual([
      ["jvm", "push"],
      ["jvm gc", "replace"],
    ]);
  });

  it("Given blur after typing, Then the pending value commits and the next search starts a new history entry", () => {
    const { session, commits } = setup();
    session.type("db");
    session.end();
    session.type("dba");
    vi.advanceTimersByTime(220);
    expect(commits).toEqual([
      ["db", "push"],
      ["dba", "push"],
    ]);
  });
});

describe("url state", () => {
  it("Given a patch, Then empty / default values are removed and unrelated params kept in order", () => {
    expect(patchSearch("?utm=x&q=old&page=3", { q: "kafka", page: 1 }, { page: "1" })).toBe("?utm=x&q=kafka");
    expect(patchSearch("?q=old", { q: "" })).toBe("");
    expect(patchSearch("", { q: "  " })).toBe("");
    expect(patchSearch("", { sort: "newest", stage: "s2" }, { sort: "newest" })).toBe("?stage=s2");
    expect(patchSearch("?a=1", { b: null, c: undefined })).toBe("?a=1");
  });

  it("Given Vietnamese and spaces, Then they round-trip through URLSearchParams", () => {
    const search = patchSearch("", { q: "giao dịch an toàn" });
    expect(new URLSearchParams(search).get("q")).toBe("giao dịch an toàn");
  });

  it("Given unknown enum or page values, Then readers fall back to defaults", () => {
    const params = new URLSearchParams("?tab=hack&page=-2&ok=week");
    expect(readEnum(params, "tab", ["users", "content"] as const, "users")).toBe("users");
    expect(readEnum(params, "ok", ["week", "all"] as const, "all")).toBe("week");
    expect(readPage(params)).toBe(1);
    expect(readPage(new URLSearchParams("?page=4"))).toBe(4);
    expect(readPage(new URLSearchParams("?page=2.5"))).toBe(1);
  });
});
