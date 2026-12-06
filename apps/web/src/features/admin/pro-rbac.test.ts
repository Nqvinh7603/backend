import { describe, expect, it } from "vitest";
import { canManagePro, type Actor } from "./rbac";
import { ADMIN_PERMISSIONS, visibleTabs } from "./sections";

const approver: Actor = { id: 2, role: "ADMIN", roleRank: 80, permissions: ["members.approve"] };

describe("Pro admin sections", () => {
  it("Given members.approve only, Then Orders and the Plans and Alerts tabs of Settings are visible", () => {
    expect(visibleTabs(approver, "orders")).toEqual(["orders"]);
    expect(visibleTabs(approver, "settings")).toEqual(["plans", "alerts"]);
  });
  it("Given no members.approve, Then no Orders, no Plans and no Alerts", () => {
    expect(visibleTabs({ id: 3, permissions: ["comments.moderate"] }, "orders")).toEqual([]);
    expect(visibleTabs({ id: 3, permissions: ["comments.moderate"] }, "settings")).toEqual([]);
  });
  it("members.approve opens the admin area in the sidebar", () => {
    expect(ADMIN_PERMISSIONS).toContain("members.approve");
  });
});

describe("canManagePro", () => {
  it("Given a member ranked below, Then allowed", () => expect(canManagePro(approver, { id: 9, rank: 10 })).toBe(true));
  it("Given a user at the same rank, Then denied", () => expect(canManagePro(approver, { id: 9, rank: 80 })).toBe(false));
  it("Given oneself, Then denied", () => expect(canManagePro(approver, { id: 2, rank: 10 })).toBe(false));
  it("Given no permission, Then denied", () => expect(canManagePro({ ...approver, permissions: [] }, { id: 9, rank: 10 })).toBe(false));
});
