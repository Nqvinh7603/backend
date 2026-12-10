import { describe, expect, it } from "vitest";
import { getStrings } from "@/lib/i18n";
import { activeKey, canSee, navGroups } from "./nav";

const groups = navGroups("vi", getStrings("vi").web.menu);
const admin = groups.find((group) => group.key === "admin")!;
const visibleLabels = (permissions: string[]) => admin.items.filter((item) => canSee(item, permissions)).map((item) => item.label);

describe("admin group of the main sidebar", () => {
  it("Given an owner, Then six pages (tabs live in each page header, not in the sidebar)", () => {
    const all = ["users.read", "roles.manage", "invites.manage", "members.approve", "content.manage", "comments.moderate", "contributions.review", "newsletter.send", "audit.read", "settings.manage"];
    expect(visibleLabels(all)).toEqual(["Tổng quan", "Người dùng", "Đơn hàng", "Nội dung", "Email", "Cài đặt"]);
    expect(admin.items.map((item) => item.href)).toEqual(["/admin/", "/admin/people/", "/admin/orders/", "/admin/content/", "/admin/email/", "/admin/settings/"]);
  });

  it("Given only comments.moderate, Then Overview and Content only", () => {
    expect(visibleLabels(["comments.moderate"])).toEqual(["Tổng quan", "Nội dung"]);
  });

  it("Given only members.approve, Then Overview, Orders and Settings (plans, alerts)", () => {
    expect(visibleLabels(["members.approve"])).toEqual(["Tổng quan", "Đơn hàng", "Cài đặt"]);
  });

  it("Given no admin permission or a guest, Then no admin item at all", () => {
    expect(visibleLabels([])).toEqual([]);
    expect(admin.items.filter((item) => canSee(item, undefined))).toEqual([]);
  });

  it("Pending-count badges: Overview is every waiting job, the others their own", () => {
    expect(admin.items.filter((item) => item.badges?.length).map((item) => [item.key, item.badges])).toEqual([
      ["admin", ["paymentsClaimed", "proRequestsPending", "commentsReported", "contributionsPending", "alertsOpen"]],
      ["admin-orders", ["paymentsClaimed", "proRequestsPending"]],
      ["admin-content", ["commentsReported", "contributionsPending"]],
      ["admin-settings", ["alertsOpen"]],
    ]);
  });

  it("English labels and /en links", () => {
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "admin")!;
    expect(en.items[0]).toMatchObject({ label: "Overview", href: "/en/admin/" });
    expect(en.items.find((item) => item.key === "admin-orders")).toMatchObject({ label: "Orders", href: "/en/admin/orders/" });
  });
});

describe("main group", () => {
  it("Resources sits in the learning group right after Exercises, public, with /en link", () => {
    const main = groups.find((group) => group.key === "main")!;
    expect(main.items.map((item) => item.key)).toEqual(["today", "roadmap", "posts", "interview", "notebook", "level-test", "simulations", "exercises", "incident-labs", "resources", "vocab"]);
    expect(main.items.find((item) => item.key === "resources")).toMatchObject({ label: "Kho tài nguyên", href: "/resources/" });
    expect(main.items.find((item) => item.key === "resources")?.requiresAuth).toBeUndefined();
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "main")!;
    expect(en.items.find((item) => item.key === "resources")).toMatchObject({ label: "Resources", href: "/en/resources/" });
  });

  it("Given /resources/, Then Resources lights up", () => {
    expect(activeKey(groups, "/resources/")).toBe("resources");
  });

  it("Level test is a public main item right after Interview, lit on its share pages too", () => {
    const main = groups.find((group) => group.key === "main")!;
    expect(main.items.find((item) => item.key === "level-test")).toMatchObject({ label: "Kiểm tra trình độ", href: "/level-test/" });
    expect(main.items.find((item) => item.key === "level-test")?.requiresAuth).toBeUndefined();
    expect(activeKey(groups, "/level-test/r/abc234xyz9kq/")).toBe("level-test");
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "main")!;
    expect(en.items.find((item) => item.key === "level-test")).toMatchObject({ label: "Level test", href: "/en/level-test/" });
  });
});

describe("notebook item", () => {
  it("Given the owner flag (reviewPr), Then Notebook shows right after Interview; otherwise it is hidden", () => {
    const item = groups.find((group) => group.key === "main")!.items.find((entry) => entry.key === "notebook")!;
    expect(item).toMatchObject({ label: "Sổ tay", href: "/notebooks/", feature: "reviewPr" });
    expect(canSee(item, [], { reviewPr: true })).toBe(true);
    expect(canSee(item, [], {})).toBe(false);
    expect(canSee(item, ["content.manage"], { levelTest: true })).toBe(false);
    expect(activeKey(groups, "/notebooks/java-core/")).toBe("notebook");
  });
});

describe("mine group", () => {
  it("My boards sits after Saved, members only, with /en link", () => {
    const mine = groups.find((group) => group.key === "mine")!;
    expect(mine.items.map((item) => item.key)).toEqual(["progress", "saved", "boards", "projects", "invite", "contributions", "leaderboard"]);
    expect(mine.items.find((item) => item.key === "contributions")).toMatchObject({ label: "Đóng góp", href: "/me/contributions/", requiresAuth: true });
    expect(mine.items.find((item) => item.key === "projects")).toMatchObject({ label: "Dự án của tôi", href: "/me/projects/", requiresAuth: true });
    expect(mine.items.find((item) => item.key === "boards")).toMatchObject({ label: "Bảng của tôi", href: "/me/boards/", requiresAuth: true });
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "mine")!;
    expect(en.items.find((item) => item.key === "boards")).toMatchObject({ label: "My boards", href: "/en/me/boards/" });
  });

  it("Given a board page, Then My boards lights up, not Progress", () => {
    expect(activeKey(groups, "/me/boards/")).toBe("boards");
    expect(activeKey(groups, "/me/boards/42/")).toBe("boards");
    expect(activeKey(groups, "/me/projects/7/questions/")).toBe("projects");
    // Bản thử cho khách không làm sáng "Bài tập" (/project) chỉ vì trùng tiền tố chữ.
    expect(activeKey(groups, "/projects/try/")).toBe("projects");
    expect(activeKey(groups, "/project/")).not.toBe("projects");
  });

  it("Given the contributor pages, Then Contributions lights up", () => {
    expect(activeKey(groups, "/me/contributions/")).toBe("contributions");
    expect(activeKey(groups, "/me/contributions/new/")).toBe("contributions");
    expect(activeKey(groups, "/contribute/")).toBe("contributions");
  });
});

describe("activeKey", () => {
  it("Given an admin tab route, Then its page lights up", () => {
    expect(activeKey(groups, "/admin/")).toBe("admin");
    expect(activeKey(groups, "/admin/sources/")).toBe("admin");
    expect(activeKey(groups, "/admin/activity/")).toBe("admin");
    expect(activeKey(groups, "/admin/people/")).toBe("admin-people");
    expect(activeKey(groups, "/admin/orders")).toBe("admin-orders");
    expect(activeKey(groups, "/admin/content/status/")).toBe("admin-content");
    expect(activeKey(groups, "/admin/settings/audit/")).toBe("admin-settings");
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

describe("unreleased features", () => {
  it("Given Review PR (a tab inside Exercises), Then the sidebar has no item of its own and its pages light up Exercises", () => {
    const items = groups.flatMap((group) => group.items);
    expect(items.some((item) => item.href.includes("/review-pr"))).toBe(false);
    expect(activeKey(groups, "/review-pr/order-list-endpoint/")).toBe("exercises");
    expect(activeKey(groups, "/project/")).toBe("exercises");
  });

  it("Given Incident labs, When /api/me has not turned its own flag on, Then the item is hidden (the Review PR flag does not count); with the flag it shows", () => {
    const item = groups.find((group) => group.key === "main")!.items.find((i) => i.key === "incident-labs")!;
    expect(item).toMatchObject({ href: "/incident-labs/", feature: "incidentLabs" });
    expect(navGroups("en", getStrings("en").web.menu)[0].items.find((i) => i.key === "incident-labs")?.href).toBe("/en/incident-labs/");
    expect(canSee(item, [], undefined)).toBe(false);
    expect(canSee(item, ["users.read"], { reviewPr: true })).toBe(false);
    expect(canSee(item, [], { incidentLabs: false })).toBe(false);
    expect(canSee(item, [], { incidentLabs: true })).toBe(true);
    expect(activeKey(groups, "/incident-labs/checkout-pool-exhaustion/")).toBe("incident-labs");
  });
});
