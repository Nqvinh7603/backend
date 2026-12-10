import { describe, expect, it } from "vitest";
import { isLaunch, isLaunched, itemsOf, moved, settingsOf, type AdminMenuItem } from "./access-admin";

const item = (key: string, group: "main" | "mine", sortOrder: number): AdminMenuItem => ({ key, group, labelVi: key, labelEn: key, path: `/${key}/`, icon: "sun", sortOrder, visible: true, audience: "EVERYONE", updatedAt: "2026-12-10T00:00:00Z" });

describe("feature launch confirmation", () => {
  it("Given an owner-only flag, When widening to everyone or to its launch audience, Then it asks to confirm the launch", () => {
    const reviewPr = { audience: "OWNER", launchAudience: "MEMBER" } as const;
    expect(isLaunch(reviewPr, "EVERYONE")).toBe(true);
    expect(isLaunch(reviewPr, "MEMBER")).toBe(true);
    expect(isLaunch(reviewPr, "STAFF")).toBe(false);
  });

  it("Given a launched flag, When narrowing it back, Then no launch confirmation", () => {
    expect(isLaunch({ audience: "EVERYONE", launchAudience: "EVERYONE" }, "STAFF")).toBe(false);
    expect(isLaunched({ audience: "EVERYONE", launchAudience: "MEMBER" })).toBe(true);
    expect(isLaunched({ audience: "PRO", launchAudience: "MEMBER" })).toBe(false);
  });
});

describe("menu order", () => {
  it("Given items of two groups, Then each group is sorted by its order", () => {
    const items = [item("b", "main", 20), item("x", "mine", 10), item("a", "main", 10)];
    expect(itemsOf(items, "main").map((i) => i.key)).toEqual(["a", "b"]);
    expect(itemsOf(items, "mine").map((i) => i.key)).toEqual(["x"]);
  });

  it("Moving up or down swaps neighbours; past either end nothing changes", () => {
    expect(moved(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moved(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });

  it("The PUT body always carries every editable field", () => {
    expect(settingsOf({ ...item("a", "main", 10), badge: "NEW", flag: "level_test" })).toEqual({ visible: true, badge: "NEW", audience: "EVERYONE", flag: "level_test", permission: null });
  });
});
