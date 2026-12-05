import { describe, expect, it } from "vitest";
import { enterWorkspaceSidebar, isWorkspacePath, pushRun, readRuns, SIDEBAR_HEAD_SCRIPT, SITE_SIDEBAR_KEY, WORKSPACE_SIDEBAR_KEY } from "./workspace-state";

function memory(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => void (data[key] = value),
    removeItem: (key: string) => void delete data[key],
  };
}

describe("workspace paths", () => {
  it.each([
    ["/practice/sua-ai-bigdecimal-equals/", true],
    ["/en/practice/p95-do-tre-tu-access-log/", true],
    ["/practice/sql/running-balance/", true],
    ["/en/practice/sql/keyset-page-2/", true],
    ["/practice/sql/", false],
    ["/en/practice/sql/", false],
    ["/project/", false],
    ["/practice/", false],
  ])("%s → %s", (path, expected) => {
    expect(isWorkspacePath(path)).toBe(expected);
  });

  it("the head script is valid JavaScript", () => {
    expect(() => new Function(SIDEBAR_HEAD_SCRIPT)).not.toThrow();
  });
});

describe("workspace sidebar", () => {
  it("given no preference, when entering, then the sidebar collapses; when leaving, then the site choice comes back", () => {
    const root = { dataset: {} as DOMStringMap };
    const session = enterWorkspaceSidebar(root, memory());
    expect(root.dataset.sidebar).toBe("collapsed");
    session.leave();
    expect(root.dataset.sidebar).toBeUndefined();
  });

  it("given the user opened it in the workspace before, when entering, then it stays open", () => {
    const root = { dataset: {} as DOMStringMap };
    enterWorkspaceSidebar(root, memory({ [WORKSPACE_SIDEBAR_KEY]: "open" }));
    expect(root.dataset.sidebar).toBeUndefined();
  });

  it("when the shell toggle is used in the workspace, then the workspace choice is saved and the site choice is kept", () => {
    const store = memory({ [SITE_SIDEBAR_KEY]: "collapsed" });
    const root = { dataset: {} as DOMStringMap };
    const session = enterWorkspaceSidebar(root, store);
    store.setItem(SITE_SIDEBAR_KEY, "open"); // what the shell toggle writes
    session.toggled(false);
    expect(store.data[WORKSPACE_SIDEBAR_KEY]).toBe("open");
    expect(store.data[SITE_SIDEBAR_KEY]).toBe("collapsed");
    session.leave();
    expect(root.dataset.sidebar).toBe("collapsed");
  });

  it("given no site choice and a toggle, then the site key is removed again", () => {
    const store = memory();
    const session = enterWorkspaceSidebar({ dataset: {} as DOMStringMap }, store);
    store.setItem(SITE_SIDEBAR_KEY, "open");
    session.toggled(false);
    expect(SITE_SIDEBAR_KEY in store.data).toBe(false);
  });

  it("given blocked storage, then entering and leaving still work", () => {
    const root = { dataset: {} as DOMStringMap };
    const session = enterWorkspaceSidebar(root, null);
    expect(root.dataset.sidebar).toBe("collapsed");
    session.toggled(true);
    session.leave();
    expect(root.dataset.sidebar).toBeUndefined();
  });
});

describe("session runs", () => {
  it("keeps the newest first, at most 30, and survives garbage", () => {
    const store = memory({ "sr-runs:x": "not json" });
    expect(readRuns(store, "x")).toEqual([]);
    for (let at = 1; at <= 32; at++) pushRun(store, "x", { at, mode: "run", status: "passed" });
    const runs = readRuns(store, "x");
    expect(runs).toHaveLength(30);
    expect(runs[0].at).toBe(32);
    expect(readRuns(store, "other")).toEqual([]);
  });
});
