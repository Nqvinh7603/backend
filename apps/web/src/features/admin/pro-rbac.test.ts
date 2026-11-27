import { describe, expect, it } from "vitest";
import { canManagePro, type Actor } from "./rbac";
import { ADMIN_PERMISSIONS, visibleSections } from "./sections";

const approver: Actor = { id: 2, role: "ADMIN", roleRank: 80, permissions: ["members.approve"] };

describe("Pro admin sections", () => {
  it("Given members.approve only, Then the four Pro sections and Alerts are visible", () => {
    expect(visibleSections(approver)).toEqual(["proOrders", "proRequests", "proMembers", "proPlans", "alerts"]);
  });
  it("Given no members.approve, Then no Pro section and no Alerts", () => {
    expect(visibleSections({ id: 3, permissions: ["comments.moderate"] })).toEqual(["comments"]);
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
