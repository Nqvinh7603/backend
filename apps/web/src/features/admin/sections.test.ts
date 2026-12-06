import { describe, expect, it } from "vitest";
import type { Actor } from "./rbac";
import { ADMIN_AREAS, ADMIN_PERMISSIONS, ADMIN_TABS, areaBadges, areaPath, areaPermissions, areaTabs, canOpen, LEGACY_ADMIN_PATHS, legacyAdminRedirect, pageHref, pagePath, visibleTabs } from "./sections";

const ALL = ["users.read", "users.manage", "roles.assign", "roles.manage", "invites.manage", "contributions.review", "settings.manage", "audit.read", "newsletter.send", "content.manage", "comments.moderate", "members.approve"];
const owner: Actor = { id: 1, role: "OWNER", roleRank: 100, permissions: ALL };
const moderator: Actor = { id: 5, role: "MODERATOR", roleRank: 30, permissions: ["comments.moderate"] };

describe("areas and tabs", () => {
  it("Given the admin area, Then five pages in sidebar order", () => {
    expect(ADMIN_AREAS).toEqual(["overview", "people", "payments", "content", "system"]);
  });

  it("Given each page, Then its tabs in order, the first at the page URL", () => {
    expect(areaTabs("overview")).toEqual(["overview", "sources"]);
    expect(areaTabs("people")).toEqual(["people", "peopleActivity", "peoplePro", "peopleNewsletter", "peopleAdmins", "invites", "roles"]);
    expect(areaTabs("payments")).toEqual(["proOrders", "proRequests", "proPlans", "proVouchers"]);
    expect(areaTabs("content")).toEqual(["content", "comments", "contributions", "newsletter"]);
    expect(areaTabs("system")).toEqual(["alerts", "audit", "settings", "banner"]);
    expect(ADMIN_AREAS.map(areaPath)).toEqual(["/admin/", "/admin/people/", "/admin/payments/", "/admin/content/", "/admin/system/"]);
  });

  it("Every tab URL sits under its page URL (tabs are sub-routes, not a second menu)", () => {
    for (const tab of ADMIN_TABS) {
      if (tab.area === "overview") continue;
      expect(tab.path.startsWith(areaPath(tab.area))).toBe(true);
    }
  });

  it("Pro members are a tab of People, not of Payments", () => {
    expect(pagePath("peoplePro")).toBe("/admin/people/pro/");
    expect(areaTabs("payments")).not.toContain("peoplePro");
  });

  it("Page badges sum the waiting work of their tabs", () => {
    expect(areaBadges("payments")).toEqual(["paymentsClaimed", "proRequestsPending"]);
    expect(areaBadges("content")).toEqual(["commentsReported", "contributionsPending"]);
    expect(areaBadges("system")).toEqual(["alertsOpen"]);
    expect(areaBadges("people")).toEqual([]);
  });

  it("ADMIN_PERMISSIONS covers exactly the tab permissions", () => {
    expect([...ADMIN_PERMISSIONS].sort()).toEqual(["audit.read", "comments.moderate", "content.manage", "contributions.review", "invites.manage", "members.approve", "newsletter.send", "roles.assign", "roles.manage", "settings.manage", "users.read"]);
    expect(areaPermissions("system").sort()).toEqual(["audit.read", "members.approve", "settings.manage"]);
  });
});

describe("visibleTabs", () => {
  it("Given an owner, Then every tab of a page", () => {
    expect(visibleTabs(owner, "people")).toEqual(areaTabs("people"));
  });
  it("Given only comments.moderate, Then Content shows Comments only and People nothing", () => {
    expect(visibleTabs(moderator, "content")).toEqual(["comments"]);
    expect(visibleTabs(moderator, "people")).toEqual([]);
    expect(visibleTabs(moderator, "overview")).toEqual(["overview"]);
  });
  it("Given roles.assign without roles.manage, Then Roles is still visible (read-only)", () => {
    expect(visibleTabs({ id: 9, permissions: ["roles.assign"] }, "people")).toEqual(["roles"]);
  });
  it("Given no user or no permissions, Then nothing", () => {
    expect(visibleTabs(null, "people")).toEqual([]);
    expect(visibleTabs({ id: 9, role: "MEMBER", permissions: [] }, "overview")).toEqual([]);
  });
});

describe("canOpen", () => {
  it("Given a member, Then no overview", () => {
    expect(canOpen({ id: 9, permissions: [] }, "overview")).toBe(false);
  });
  it("Given a moderator, Then tabs outside their permissions cannot be opened", () => {
    expect(canOpen(moderator, "comments")).toBe(true);
    expect(canOpen(moderator, "content")).toBe(false);
    expect(canOpen(moderator, "proOrders")).toBe(false);
    expect(canOpen(moderator, "overview")).toBe(true);
  });
});

describe("pageHref", () => {
  it("Given a locale and a pre-applied filter, Then a locale URL with the query", () => {
    expect(pageHref("vi", "proOrders", { status: "PAID_CLAIMED" })).toBe("/admin/payments/?status=PAID_CLAIMED");
    expect(pageHref("en", "overview")).toBe("/en/admin/");
    expect(pageHref("en", "comments", { filter: "REPORTED" })).toBe("/en/admin/content/comments/?filter=REPORTED");
  });
});

describe("legacyAdminRedirect", () => {
  const search = (query: string) => new URLSearchParams(query);
  it("Given an old section URL, Then the new tab URL, keeping locale and parameters", () => {
    expect(legacyAdminRedirect("/admin/users", search("q=an"), "vi")).toBe("/admin/people/?q=an");
    expect(legacyAdminRedirect("/admin/pro/members", search(""), "en")).toBe("/en/admin/people/pro/");
    expect(legacyAdminRedirect("/admin/pro/orders", search("status=PAID_CLAIMED"), "vi")).toBe("/admin/payments/?status=PAID_CLAIMED");
    expect(legacyAdminRedirect("/admin/pro", search(""), "vi")).toBe("/admin/payments/");
    expect(legacyAdminRedirect("/admin/comments", search("filter=REPORTED"), "vi")).toBe("/admin/content/comments/?filter=REPORTED");
    expect(legacyAdminRedirect("/admin/alerts", search(""), "vi")).toBe("/admin/system/");
    expect(legacyAdminRedirect("/admin/settings", search(""), "en")).toBe("/en/admin/system/settings/");
  });
  it("Every old URL maps to a tab whose path differs from it", () => {
    for (const [path, key] of Object.entries(LEGACY_ADMIN_PATHS)) expect(pagePath(key)).not.toBe(`${path}/`);
  });
  it("Given an old ?tab= link, Then the new tab URL, keeping the other parameters", () => {
    expect(legacyAdminRedirect("/admin", search("tab=users&q=an"), "vi")).toBe("/admin/people/?q=an");
    expect(legacyAdminRedirect("/admin", search("tab=pro"), "vi")).toBe("/admin/payments/requests/");
    expect(legacyAdminRedirect("/admin", search("tab=audit"), "en")).toBe("/en/admin/system/audit/");
  });
  it("Given an unknown tab, Then the overview without ?tab", () => {
    expect(legacyAdminRedirect("/admin", search("tab=nope"), "vi")).toBe("/admin/");
  });
  it("Given a current URL or another path, Then no redirect", () => {
    expect(legacyAdminRedirect("/admin", search("q=x"), "vi")).toBeNull();
    expect(legacyAdminRedirect("/admin/people", search("tab=users"), "vi")).toBeNull();
    expect(legacyAdminRedirect("/admin/content", search(""), "vi")).toBeNull();
    expect(legacyAdminRedirect("/admin/sources", search(""), "vi")).toBeNull();
    expect(legacyAdminRedirect("/posts", search("tab=users"), "vi")).toBeNull();
  });
});
