import { describe, expect, it } from "vitest";
import type { Actor } from "./rbac";
import { ADMIN_AREAS, ADMIN_PERMISSIONS, ADMIN_TABS, areaBadges, areaPages, areaPath, areaPermissions, areaTabs, canOpen, isSubPage, LEGACY_ADMIN_PATHS, legacyAdminRedirect, pageHref, pagePath, visibleTabs } from "./sections";

const ALL = ["users.read", "users.manage", "roles.assign", "roles.manage", "invites.manage", "contributions.review", "settings.manage", "audit.read", "newsletter.send", "content.manage", "comments.moderate", "members.approve", "orders.view", "plans.manage", "analytics.read"];
const owner: Actor = { id: 1, role: "OWNER", roleRank: 100, permissions: ALL };
const moderator: Actor = { id: 5, role: "MODERATOR", roleRank: 30, permissions: ["comments.moderate"] };

describe("areas and tabs (option A: at most two levels)", () => {
  it("Given the admin area, Then nine sidebar pages (Access holds features and the menu; Level test has its own)", () => {
    expect(ADMIN_AREAS).toEqual(["overview", "people", "orders", "courses", "content", "levelTest", "email", "access", "settings"]);
    expect(ADMIN_AREAS.map(areaPath)).toEqual(["/admin/", "/admin/people/", "/admin/orders/", "/admin/courses/", "/admin/content/", "/admin/level-test/", "/admin/email/", "/admin/access/", "/admin/settings/"]);
  });

  it("Given features.manage or menu.manage, Then only their own Access tab opens", () => {
    expect(areaTabs("access")).toEqual(["features", "menu", "roles", "accessAudit"]);
    expect(visibleTabs({ id: 3, permissions: ["features.manage"] }, "access")).toEqual(["features"]);
    expect(visibleTabs({ id: 3, permissions: ["menu.manage"] }, "access")).toEqual(["menu"]);
    expect(visibleTabs(owner, "access")).toEqual(["roles", "accessAudit"]);
  });

  it("Given each page, Then People and Orders have no tab row; Activity, Sources and Referrals are sub-pages of Overview", () => {
    expect(areaTabs("overview")).toEqual(["overview"]);
    expect(areaPages("overview")).toEqual(["overview", "activity", "sources", "referrals", "aiSpend"]);
    expect(isSubPage("levelTest")).toBe(false);
    expect(isSubPage("referrals")).toBe(true);
    expect(isSubPage("activity")).toBe(true);
    expect(isSubPage("people")).toBe(false);
    expect(areaTabs("people")).toEqual(["people"]);
    expect(areaTabs("orders")).toEqual(["orders"]);
    expect(areaTabs("content")).toEqual(["moderation", "feedback", "contentStatus"]);
    expect(areaTabs("settings")).toEqual(["plans", "banner", "access", "alerts", "audit", "system"]);
    expect(areaTabs("email")).toEqual(["email", "emailAutomations", "campaigns", "emailLog"]);
  });

  it("Given analytics.read, Then Level test is its own sidebar page with five tabs (overview, attempts, board, prizes, bank)", () => {
    expect(areaTabs("levelTest")).toEqual(["levelTest", "levelTestAttempts", "levelTestBoard", "levelTestPrizes", "levelTestBank"]);
    expect(pagePath("levelTestBank")).toBe("/admin/level-test/bank/");
    expect(areaPath("levelTest")).toBe("/admin/level-test/");
    expect(pagePath("levelTestAttempts")).toBe("/admin/level-test/attempts/");
    expect(visibleTabs({ id: 7, permissions: ["analytics.read"] }, "levelTest")).toHaveLength(5);
    expect(visibleTabs(moderator, "levelTest")).toEqual([]);
    expect(areaPermissions("levelTest")).toEqual(["analytics.read"]);
  });

  it("Given newsletter.send or users.read, Then every Email tab (writing is checked per action); old newsletter URLs land on Campaigns", () => {
    expect(visibleTabs({ id: 9, permissions: ["newsletter.send"] }, "email")).toEqual(["email", "emailAutomations", "campaigns", "emailLog"]);
    expect(visibleTabs({ id: 9, permissions: ["users.read"] }, "email")).toEqual(["email", "emailAutomations", "campaigns", "emailLog"]);
    expect(legacyAdminRedirect("/admin/settings/newsletter", new URLSearchParams(), "vi")).toBe("/admin/email/campaigns/");
    expect(legacyAdminRedirect("/admin/newsletter", new URLSearchParams(), "en")).toBe("/en/admin/email/campaigns/");
  });

  it("Every tab URL sits under its page URL (tabs are sub-routes, not a second menu)", () => {
    for (const tab of ADMIN_TABS) {
      if (tab.area === "overview") continue;
      expect(tab.path.startsWith(areaPath(tab.area))).toBe(true);
    }
  });

  it("Sidebar badges: Overview counts every waiting job, Orders and Content their own, Settings the alerts", () => {
    expect(areaBadges("overview")).toEqual(["paymentsClaimed", "proRequestsPending", "commentsReported", "contributionsPending", "bugReportsNew", "alertsOpen"]);
    expect(areaBadges("orders")).toEqual(["paymentsClaimed", "proRequestsPending"]);
    expect(areaBadges("content")).toEqual(["commentsReported", "contributionsPending", "bugReportsNew"]);
    expect(areaBadges("settings")).toEqual(["alertsOpen"]);
    expect(areaBadges("people")).toEqual([]);
  });

  it("ADMIN_PERMISSIONS covers exactly the page permissions", () => {
    expect([...ADMIN_PERMISSIONS].sort()).toEqual(["analytics.read", "audit.read", "comments.moderate", "content.manage", "contributions.review", "features.manage", "invites.manage", "members.approve", "menu.manage", "newsletter.send", "orders.view", "plans.manage", "roles.assign", "roles.manage", "settings.manage", "users.read"]);
    expect(areaPermissions("overview")).toEqual(expect.arrayContaining(["analytics.read", "orders.view"]));
    expect(areaPermissions("content").sort()).toEqual(["comments.moderate", "content.manage", "contributions.review"]);
  });
});

describe("visibleTabs", () => {
  it("Given an owner, Then every tab of a page", () => {
    expect(visibleTabs(owner, "settings")).toEqual(areaTabs("settings"));
  });
  it("Given only comments.moderate, Then Content shows Comments & contributions only and People nothing", () => {
    expect(visibleTabs(moderator, "content")).toEqual(["moderation"]);
    expect(visibleTabs(moderator, "people")).toEqual([]);
    expect(visibleTabs(moderator, "overview")).toEqual(["overview"]);
  });
  it("Given roles.assign without roles.manage, Then the Roles tab is still visible (read-only); invites need invites.manage", () => {
    expect(visibleTabs({ id: 9, permissions: ["roles.assign"] }, "access")).toEqual(["roles"]);
    expect(visibleTabs({ id: 9, permissions: ["roles.assign"] }, "settings")).toEqual([]);
    expect(visibleTabs({ id: 9, permissions: ["invites.manage"] }, "settings")).toEqual(["access"]);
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
  it("Given a moderator, Then pages outside their permissions cannot be opened", () => {
    expect(canOpen(moderator, "moderation")).toBe(true);
    expect(canOpen(moderator, "contentStatus")).toBe(false);
    expect(canOpen(moderator, "orders")).toBe(false);
    expect(canOpen(moderator, "activity")).toBe(false);
    expect(canOpen(moderator, "overview")).toBe(true);
  });
  it("Given contributions.review only, Then the merged Content table opens", () => {
    expect(canOpen({ id: 9, permissions: ["contributions.review"] }, "moderation")).toBe(true);
  });
});

describe("pageHref", () => {
  it("Given a locale and a pre-applied filter, Then a locale URL with the query", () => {
    expect(pageHref("vi", "orders", { status: "action" })).toBe("/admin/orders/?status=action");
    expect(pageHref("en", "overview")).toBe("/en/admin/");
    expect(pageHref("en", "moderation", { type: "comment" })).toBe("/en/admin/content/?type=comment");
    expect(pageHref("vi", "activity")).toBe("/admin/activity/");
  });
});

describe("legacyAdminRedirect", () => {
  const search = (query: string) => new URLSearchParams(query);
  // Bảng đầy đủ: mọi URL cũ → URL mới kèm bộ lọc tương đương.
  const TABLE: [string, string][] = [
    ["/admin/people/activity", "/admin/activity/"],
    ["/admin/people/pro", "/admin/people/?plan=pro"],
    ["/admin/people/newsletter", "/admin/people/?consent=yes"],
    ["/admin/people/admins", "/admin/people/?role=staff"],
    ["/admin/people/invites", "/admin/settings/access/"],
    ["/admin/people/roles", "/admin/access/roles/"],
    ["/admin/payments", "/admin/orders/?kind=order"],
    ["/admin/payments/requests", "/admin/orders/?kind=request"],
    ["/admin/payments/plans", "/admin/settings/"],
    ["/admin/payments/vouchers", "/admin/settings/"],
    ["/admin/content/comments", "/admin/content/?type=comment"],
    ["/admin/content/contributions", "/admin/content/?type=contribution"],
    ["/admin/content/newsletter", "/admin/email/campaigns/"],
    ["/admin/settings/newsletter", "/admin/email/campaigns/"],
    ["/admin/system", "/admin/settings/alerts/"],
    ["/admin/system/audit", "/admin/settings/audit/"],
    ["/admin/system/settings", "/admin/settings/system/"],
    ["/admin/system/banner", "/admin/settings/banner/"],
    ["/admin/users", "/admin/people/"],
    ["/admin/roles", "/admin/access/roles/"],
    ["/admin/invites", "/admin/settings/access/"],
    ["/admin/pro", "/admin/orders/"],
    ["/admin/pro/orders", "/admin/orders/?kind=order"],
    ["/admin/pro/requests", "/admin/orders/?kind=request"],
    ["/admin/pro/members", "/admin/people/?plan=pro"],
    ["/admin/pro/plans", "/admin/settings/"],
    ["/admin/comments", "/admin/content/?type=comment"],
    ["/admin/contributions", "/admin/content/?type=contribution"],
    ["/admin/newsletter", "/admin/email/campaigns/"],
    ["/admin/alerts", "/admin/settings/alerts/"],
    ["/admin/audit", "/admin/settings/audit/"],
  ];

  it.each(TABLE)("Given the old URL %s, Then %s", (from, to) => {
    expect(legacyAdminRedirect(from, search(""), "vi")).toBe(to);
  });

  it("The table covers every legacy path", () => {
    expect(Object.keys(LEGACY_ADMIN_PATHS).sort()).toEqual(TABLE.map(([from]) => from).sort());
  });

  it("Every old URL maps to a page whose path differs from it", () => {
    for (const [path, target] of Object.entries(LEGACY_ADMIN_PATHS)) expect(pagePath(target.key)).not.toBe(`${path}/`);
  });

  it("Given /en and extra parameters, Then they are kept next to the equivalent filter", () => {
    expect(legacyAdminRedirect("/admin/pro/members", search("q=an"), "en")).toBe("/en/admin/people/?plan=pro&q=an");
    expect(legacyAdminRedirect("/admin/payments", search("status=PAID_CLAIMED"), "vi")).toBe("/admin/orders/?kind=order&status=PAID_CLAIMED");
    expect(legacyAdminRedirect("/admin/system", search("status=OPEN"), "vi")).toBe("/admin/settings/alerts/?status=OPEN");
  });

  it("Given the old comments filter, Then the Content table's needs-action filter", () => {
    expect(legacyAdminRedirect("/admin/content/comments", search("filter=REPORTED"), "vi")).toBe("/admin/content/?type=comment&status=action");
    expect(legacyAdminRedirect("/admin/comments", search("filter=HIDDEN"), "vi")).toBe("/admin/content/?type=comment&status=action");
    expect(legacyAdminRedirect("/admin/comments", search("filter=BANS"), "vi")).toBe("/admin/content/?type=comment");
  });

  it("Given an old ?tab= link, Then the new page URL, keeping the other parameters", () => {
    expect(legacyAdminRedirect("/admin", search("tab=users&q=an"), "vi")).toBe("/admin/people/?q=an");
    expect(legacyAdminRedirect("/admin", search("tab=pro"), "vi")).toBe("/admin/orders/?kind=request");
    expect(legacyAdminRedirect("/admin", search("tab=audit"), "en")).toBe("/en/admin/settings/audit/");
    expect(legacyAdminRedirect("/admin", search("tab=content"), "vi")).toBe("/admin/content/status/");
  });

  it("Given an unknown tab, Then the overview without ?tab", () => {
    expect(legacyAdminRedirect("/admin", search("tab=nope"), "vi")).toBe("/admin/");
  });

  it("Given a current URL or another path, Then no redirect", () => {
    expect(legacyAdminRedirect("/admin", search("q=x"), "vi")).toBeNull();
    for (const path of ["/admin/people", "/admin/orders", "/admin/content", "/admin/content/status", "/admin/sources", "/admin/referrals", "/admin/level-test", "/admin/activity", "/admin/settings", "/admin/settings/alerts"]) {
      expect(legacyAdminRedirect(path, search("tab=users"), "vi")).toBeNull();
    }
    expect(legacyAdminRedirect("/posts", search("tab=users"), "vi")).toBeNull();
  });
});
