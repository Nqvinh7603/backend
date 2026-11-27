import { describe, expect, it } from "vitest";
import type { Actor } from "./rbac";
import { ADMIN_PERMISSIONS, badgeCount, canOpen, legacyAdminRedirect, navGroupsFor, pageForPath, pageHref, visibleSections } from "./sections";

const ALL = ["users.read", "users.manage", "roles.assign", "roles.manage", "invites.manage", "contributions.review", "settings.manage", "audit.read", "newsletter.send", "content.manage", "comments.moderate", "members.approve"];
const owner: Actor = { id: 1, role: "OWNER", roleRank: 100, permissions: ALL };
const moderator: Actor = { id: 5, role: "MODERATOR", roleRank: 30, permissions: ["comments.moderate"] };

describe("visibleSections", () => {
  it("Given an owner, Then every section in menu order", () => {
    expect(visibleSections(owner)).toEqual(["users", "roles", "invites", "proOrders", "proRequests", "proMembers", "proPlans", "content", "comments", "contributions", "newsletter", "alerts", "audit", "settings"]);
  });
  it("Given only contributions.review, Then only Contributions", () => {
    expect(visibleSections({ id: 3, permissions: ["contributions.review"] })).toEqual(["contributions"]);
  });
  it("Given roles.assign without roles.manage, Then Roles is still visible (read-only)", () => {
    expect(visibleSections({ id: 9, permissions: ["roles.assign"] })).toEqual(["roles"]);
  });
  it("Given no user or no permissions, Then nothing", () => {
    expect(visibleSections(null)).toEqual([]);
    expect(visibleSections({ id: 9, role: "MEMBER", permissions: [] })).toEqual([]);
  });
  it("ADMIN_PERMISSIONS covers exactly the section permissions", () => {
    expect([...ADMIN_PERMISSIONS].sort()).toEqual(["audit.read", "comments.moderate", "content.manage", "contributions.review", "invites.manage", "members.approve", "newsletter.send", "roles.assign", "roles.manage", "settings.manage", "users.read"]);
  });
});

describe("navGroupsFor", () => {
  it("Given an owner, Then six groups with Overview first", () => {
    expect(navGroupsFor(owner).map((entry) => entry.group)).toEqual(["overview", "people", "pro", "content", "newsletter", "system"]);
    expect(navGroupsFor(owner).find((entry) => entry.group === "pro")?.items).toEqual(["proOrders", "proRequests", "proMembers", "proPlans"]);
  });
  it("Given only comments.moderate, Then Overview and Content with Comments only; empty groups are hidden", () => {
    expect(navGroupsFor(moderator)).toEqual([
      { group: "overview", items: ["overview"] },
      { group: "content", items: ["comments"] },
    ]);
  });
  it("Given a member, Then no menu and no overview", () => {
    expect(navGroupsFor({ id: 9, permissions: [] })).toEqual([]);
    expect(canOpen({ id: 9, permissions: [] }, "overview")).toBe(false);
  });
  it("Given a moderator, Then sections outside their permissions cannot be opened", () => {
    expect(canOpen(moderator, "comments")).toBe(true);
    expect(canOpen(moderator, "proOrders")).toBe(false);
    expect(canOpen(moderator, "overview")).toBe(true);
  });
});

describe("pageForPath and pageHref", () => {
  it("Given section paths with or without the trailing slash, Then the matching section", () => {
    expect(pageForPath("/admin/")).toBe("overview");
    expect(pageForPath("/admin")).toBe("overview");
    expect(pageForPath("/admin/pro/orders/")).toBe("proOrders");
    expect(pageForPath("/admin/pro/requests")).toBe("proRequests");
    expect(pageForPath("/admin/users/")).toBe("users");
    expect(pageForPath("/admin/unknown/")).toBe("overview");
  });
  it("Given a locale and a pre-applied filter, Then a locale URL with the query", () => {
    expect(pageHref("vi", "proOrders", { status: "PAID_CLAIMED" })).toBe("/admin/pro/orders/?status=PAID_CLAIMED");
    expect(pageHref("en", "overview")).toBe("/en/admin/");
  });
});

describe("badgeCount", () => {
  it("Given a summary, Then the count of the section's badge, 0 when missing or hidden", () => {
    const summary = { paymentsClaimed: 3, commentsReported: null };
    expect(badgeCount(summary, "proOrders")).toBe(3);
    expect(badgeCount(summary, "comments")).toBe(0);
    expect(badgeCount(summary, "users")).toBe(0);
    expect(badgeCount(undefined, "proOrders")).toBe(0);
  });
});

describe("legacyAdminRedirect", () => {
  const search = (query: string) => new URLSearchParams(query);
  it("Given an old ?tab= link, Then the section URL, keeping the other parameters", () => {
    expect(legacyAdminRedirect("/admin", search("tab=users&q=an"), "vi")).toBe("/admin/users/?q=an");
    expect(legacyAdminRedirect("/admin", search("tab=pro"), "vi")).toBe("/admin/pro/requests/");
    expect(legacyAdminRedirect("/admin", search("tab=audit"), "en")).toBe("/en/admin/audit/");
  });
  it("Given an unknown tab, Then the overview without ?tab", () => {
    expect(legacyAdminRedirect("/admin", search("tab=nope"), "vi")).toBe("/admin/");
  });
  it("Given no tab or another path, Then no redirect", () => {
    expect(legacyAdminRedirect("/admin", search("q=x"), "vi")).toBeNull();
    expect(legacyAdminRedirect("/admin/users", search("tab=users"), "vi")).toBeNull();
    expect(legacyAdminRedirect("/posts", search("tab=users"), "vi")).toBeNull();
  });
});
