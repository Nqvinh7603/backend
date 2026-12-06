import { describe, expect, it } from "vitest";
import { getStrings } from "@/lib/i18n";
import { activeKey, canSee, navGroups } from "./nav";

const groups = navGroups("vi", getStrings("vi").web.menu);
const admin = groups.find((group) => group.key === "admin")!;
const visibleLabels = (permissions: string[]) => admin.items.filter((item) => canSee(item, permissions)).map((item) => item.label);

describe("admin group of the main sidebar", () => {
  it("Given an owner, Then five pages (tabs live in each page header, not in the sidebar)", () => {
    const all = ["users.read", "roles.manage", "invites.manage", "members.approve", "content.manage", "comments.moderate", "contributions.review", "newsletter.send", "audit.read", "settings.manage"];
    expect(visibleLabels(all)).toEqual(["Tổng quan", "Người dùng", "Thanh toán", "Nội dung", "Hệ thống"]);
    expect(admin.items.map((item) => item.href)).toEqual(["/admin/", "/admin/people/", "/admin/payments/", "/admin/content/", "/admin/system/"]);
  });

  it("Given only comments.moderate, Then Overview and Content only", () => {
    expect(visibleLabels(["comments.moderate"])).toEqual(["Tổng quan", "Nội dung"]);
  });

  it("Given only members.approve, Then Overview, Payments and System (alerts)", () => {
    expect(visibleLabels(["members.approve"])).toEqual(["Tổng quan", "Thanh toán", "Hệ thống"]);
  });

  it("Given no admin permission or a guest, Then no admin item at all", () => {
    expect(visibleLabels([])).toEqual([]);
    expect(admin.items.filter((item) => canSee(item, undefined))).toEqual([]);
  });

  it("Pending-count badges add up the waiting work of each page", () => {
    expect(admin.items.filter((item) => item.badges?.length).map((item) => [item.key, item.badges])).toEqual([
      ["admin-payments", ["paymentsClaimed", "proRequestsPending"]],
      ["admin-content", ["commentsReported", "contributionsPending"]],
      ["admin-system", ["alertsOpen"]],
    ]);
  });

  it("English labels and /en links", () => {
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "admin")!;
    expect(en.items[0]).toMatchObject({ label: "Overview", href: "/en/admin/" });
    expect(en.items.find((item) => item.key === "admin-payments")).toMatchObject({ label: "Payments", href: "/en/admin/payments/" });
  });
});

describe("main group", () => {
  it("Resources sits in the learning group right after Exercises, public, with /en link", () => {
    const main = groups.find((group) => group.key === "main")!;
    expect(main.items.map((item) => item.key)).toEqual(["today", "roadmap", "posts", "interview", "simulations", "exercises", "resources", "vocab"]);
    expect(main.items.find((item) => item.key === "resources")).toMatchObject({ label: "Kho tài nguyên", href: "/resources/" });
    expect(main.items.find((item) => item.key === "resources")?.requiresAuth).toBeUndefined();
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "main")!;
    expect(en.items.find((item) => item.key === "resources")).toMatchObject({ label: "Resources", href: "/en/resources/" });
  });

  it("Given /resources/, Then Resources lights up", () => {
    expect(activeKey(groups, "/resources/")).toBe("resources");
  });
});

describe("mine group", () => {
  it("My boards sits after Saved, members only, with /en link", () => {
    const mine = groups.find((group) => group.key === "mine")!;
    expect(mine.items.map((item) => item.key)).toEqual(["progress", "saved", "boards", "invite", "leaderboard"]);
    expect(mine.items.find((item) => item.key === "boards")).toMatchObject({ label: "Bảng của tôi", href: "/me/boards/", requiresAuth: true });
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "mine")!;
    expect(en.items.find((item) => item.key === "boards")).toMatchObject({ label: "My boards", href: "/en/me/boards/" });
  });

  it("Given a board page, Then My boards lights up, not Progress", () => {
    expect(activeKey(groups, "/me/boards/")).toBe("boards");
    expect(activeKey(groups, "/me/boards/42/")).toBe("boards");
  });
});

describe("activeKey", () => {
  it("Given an admin tab route, Then its page lights up", () => {
    expect(activeKey(groups, "/admin/")).toBe("admin");
    expect(activeKey(groups, "/admin/sources/")).toBe("admin");
    expect(activeKey(groups, "/admin/people/pro/")).toBe("admin-people");
    expect(activeKey(groups, "/admin/payments/requests")).toBe("admin-payments");
    expect(activeKey(groups, "/admin/content/comments/")).toBe("admin-content");
    expect(activeKey(groups, "/admin/system/audit/")).toBe("admin-system");
    expect(activeKey(groups, "/admin/unknown/")).toBe("admin");
  });

  it("Other routes keep their own item", () => {
    expect(activeKey(groups, "/me/saved/")).toBe("saved");
    expect(activeKey(groups, "/")).toBe("today");
  });

  it("Given /me sub-pages without their own item, Then Progress lights only on /me itself", () => {
    expect(activeKey(groups, "/me/")).toBe("progress");
    expect(activeKey(groups, "/me")).toBe("progress");
    expect(activeKey(groups, "/me/pro/")).toBeUndefined();
    expect(activeKey(groups, "/me/ide/")).toBeUndefined();
  });
});

describe("roadmap entry", () => {
  const groups = navGroups("vi", getStrings("vi").web.menu);

  it("Given the Roadmap page, When the sidebar picks the active item, Then Roadmap lights up, not Interview", () => {
    expect(activeKey(groups, "/roadmap/")).toBe("roadmap");
    expect(activeKey(groups, "/roadmap")).toBe("roadmap");
  });

  it("Given an Interview page, When the sidebar picks the active item, Then Interview lights up, not Roadmap", () => {
    expect(activeKey(groups, "/interview/")).toBe("interview");
    expect(activeKey(groups, "/interview/java-core/")).toBe("interview");
    expect(activeKey(groups, "/interview/mock/")).toBe("interview");
  });

  it("Given the Roadmap menu item, Then it links to /roadmap/ in both languages", () => {
    expect(groups[0].items.find((item) => item.key === "roadmap")?.href).toBe("/roadmap/");
    expect(navGroups("en", getStrings("en").web.menu)[0].items.find((item) => item.key === "roadmap")?.href).toBe("/en/roadmap/");
  });
});
