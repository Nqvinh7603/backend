import { describe, expect, it } from "vitest";
import { ADMIN_PERMISSIONS, canManagePro, visibleTabs, type Actor } from "./rbac";

const approver: Actor = { id: 2, role: "ADMIN", roleRank: 80, permissions: ["members.approve"] };

describe("Pro admin tabs", () => {
  it("Given members.approve only, Then the Pro and Alerts tabs are visible", () => {
    expect(visibleTabs(approver)).toEqual(["pro", "alerts"]);
  });
  it("Given no members.approve, Then neither tab", () => {
    expect(visibleTabs({ id: 3, permissions: ["comments.moderate"] })).not.toContain("pro");
    expect(visibleTabs({ id: 3, permissions: ["comments.moderate"] })).not.toContain("alerts");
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
