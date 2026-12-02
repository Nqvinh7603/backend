import { describe, expect, it } from "vitest";
import type { Actor } from "./rbac";
import { ADMIN_PERMISSIONS, canOpen, legacyAdminRedirect, pageHref, visibleSections } from "./sections";

const ALL = ["users.read", "users.manage", "roles.assign", "roles.manage", "invites.manage", "contributions.review", "settings.manage", "audit.read", "newsletter.send", "content.manage", "comments.moderate", "members.approve"];
const owner: Actor = { id: 1, role: "OWNER", roleRank: 100, permissions: ALL };
const moderator: Actor = { id: 5, role: "MODERATOR", roleRank: 30, permissions: ["comments.moderate"] };

describe("visibleSections", () => {
  it("Given an owner, Then every section in menu order", () => {
    expect(visibleSections(owner)).toEqual(["users", "roles", "invites", "sources", "proOrders", "proRequests", "proMembers", "proPlans", "content", "comments", "contributions", "newsletter", "alerts", "audit", "settings"]);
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

describe("canOpen", () => {
  it("Given a member, Then no overview", () => {
    expect(canOpen({ id: 9, permissions: [] }, "overview")).toBe(false);
  });
  it("Given a moderator, Then sections outside their permissions cannot be opened", () => {
    expect(canOpen(moderator, "comments")).toBe(true);
    expect(canOpen(moderator, "proOrders")).toBe(false);
    expect(canOpen(moderator, "overview")).toBe(true);
  });
});

describe("pageHref", () => {
  it("Given a locale and a pre-applied filter, Then a locale URL with the query", () => {
    expect(pageHref("vi", "proOrders", { status: "PAID_CLAIMED" })).toBe("/admin/pro/orders/?status=PAID_CLAIMED");
    expect(pageHref("en", "overview")).toBe("/en/admin/");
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
