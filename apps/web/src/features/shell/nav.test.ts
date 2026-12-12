import { describe, expect, it } from "vitest";
import { getStrings } from "@/lib/i18n";
import { GUEST, viewerOf } from "@/features/access/audience";
import { activeKey, canSee, groupsFromMenu, navGroups, type MenuApiItem } from "./nav";

const groups = navGroups("vi", getStrings("vi").web.menu);
const admin = groups.find((group) => group.key === "admin")!;
const visibleLabels = (permissions: string[]) => admin.items.filter((item) => canSee(item, permissions)).map((item) => item.label);

describe("admin group of the main sidebar", () => {
  it("Given an owner, Then the admin pages (tabs live in each page header, not in the sidebar)", () => {
    const all = ["users.read", "roles.manage", "invites.manage", "members.approve", "content.manage", "comments.moderate", "contributions.review", "newsletter.send", "audit.read", "settings.manage", "features.manage", "menu.manage"];
    expect(visibleLabels(all)).toEqual(["Tổng quan", "Người dùng", "Đơn hàng", "Nội dung", "Email", "Phân quyền", "Cài đặt"]);
    expect(admin.items.map((item) => item.href)).toEqual(["/admin/", "/admin/people/", "/admin/orders/", "/admin/content/", "/admin/level-test/", "/admin/email/", "/admin/access/", "/admin/settings/"]);
  });

  it("Given analytics.read, Then Level test is its own sidebar item next to Overview", () => {
    expect(visibleLabels(["analytics.read"])).toEqual(["Tổng quan", "Kiểm tra trình độ"]);
  });

  it("Given an admin without features.manage or menu.manage, Then no Access item", () => {
    expect(visibleLabels(["users.read", "settings.manage"])).not.toContain("Phân quyền");
  });

  it("Given only comments.moderate, Then Overview and Content only", () => {
    expect(visibleLabels(["comments.moderate"])).toEqual(["Tổng quan", "Nội dung"]);
  });

  it("Given members.approve with orders.view and plans.manage, Then Overview, Orders and Settings (plans, alerts)", () => {
    expect(visibleLabels(["members.approve", "orders.view", "plans.manage"])).toEqual(["Tổng quan", "Đơn hàng", "Cài đặt"]);
  });

  it("Given no admin permission or a guest, Then no admin item at all", () => {
    expect(visibleLabels([])).toEqual([]);
    expect(admin.items.filter((item) => canSee(item, undefined))).toEqual([]);
  });

  it("Pending-count badges: Overview is every waiting job, the others their own", () => {
    expect(admin.items.filter((item) => item.badges?.length).map((item) => [item.key, item.badges])).toEqual([
      ["admin", ["paymentsClaimed", "proRequestsPending", "commentsReported", "contributionsPending", "bugReportsNew", "alertsOpen"]],
      ["admin-orders", ["paymentsClaimed", "proRequestsPending"]],
      ["admin-content", ["commentsReported", "contributionsPending", "bugReportsNew"]],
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
    expect(main.items.map((item) => item.key)).toEqual(["today", "roadmap", "posts", "interview", "notebook", "level-test", "simulations", "exercises", "resources", "vocab"]);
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
  it("Given the notebook flag, Then Notebook shows right after Interview; otherwise it is hidden (reviewPr alone no longer opens it)", () => {
    const item = groups.find((group) => group.key === "main")!.items.find((entry) => entry.key === "notebook")!;
    expect(item).toMatchObject({ label: "Sổ tay", href: "/notebooks/", feature: "notebook" });
    expect(canSee(item, [], { notebook: true })).toBe(true);
    expect(canSee(item, [], { reviewPr: true })).toBe(false);
    expect(canSee(item, [], {})).toBe(false);
    expect(canSee(item, ["content.manage"], { levelTest: true })).toBe(false);
    expect(activeKey(groups, "/notebooks/java-core/")).toBe("notebook");
  });
});

describe("mine group", () => {
  it("My boards sits after Saved, members only, with /en link", () => {
    const mine = groups.find((group) => group.key === "mine")!;
    expect(mine.items.map((item) => item.key)).toEqual(["progress", "plan", "saved", "boards", "projects", "invite", "contributions", "leaderboard"]);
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
    expect(activeKey(groups, "/admin/level-test/attempts/")).toBe("admin-levelTest");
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

  it("Given Incident labs (a tab inside Exercises since 11/12/2026), Then the sidebar has no item of its own and its pages light up Exercises", () => {
    for (const locale of ["vi", "en"] as const) {
      const items = navGroups(locale, getStrings(locale).web.menu).flatMap((group) => group.items);
      expect(items.some((item) => item.key === "incident-labs" || item.href.includes("/incident-labs"))).toBe(false);
    }
    expect(activeKey(groups, "/incident-labs/checkout-pool-exhaustion/")).toBe("exercises");
    expect(activeKey(groups, "/incident-labs/")).toBe("exercises");
  });

  it("Given an old API menu that still lists incident-labs, When the sidebar is built, Then that row does not reuse Exercises' highlight", () => {
    const fromApi = groupsFromMenu("vi", getStrings("vi").web.menu, [
      { key: "exercises", group: "main", labelVi: "Bài tập", labelEn: "Exercises", path: "/project/", icon: "code", audience: "EVERYONE" },
    ]);
    expect(activeKey(fromApi, "/incident-labs/checkout-pool-exhaustion/")).toBe("exercises");
  });
});

describe("menu from the API", () => {
  const api: MenuApiItem[] = [
    { key: "interview", group: "main", labelVi: "Phỏng vấn", labelEn: "Interview", path: "/interview/", icon: "messages-square", audience: "EVERYONE" },
    { key: "today", group: "main", labelVi: "Hôm nay", labelEn: "Today", path: "/", icon: "sun", badge: "NEW", audience: "EVERYONE" },
    { key: "level-test", group: "main", labelVi: "Kiểm tra", labelEn: "Level test", path: "/level-test/", icon: "gauge", audience: "EVERYONE", flag: "levelTest" },
    { key: "boards", group: "mine", labelVi: "Bảng", labelEn: "Boards", path: "/me/boards/", icon: "square-kanban", audience: "PRO" },
  ];
  const fromApi = groupsFromMenu("vi", getStrings("vi").web.menu, api);

  it("Given the API order and labels, Then the sidebar follows them and keeps how each item lights up", () => {
    const main = fromApi.find((group) => group.key === "main")!;
    expect(main.items.map((item) => item.key)).toEqual(["interview", "today", "level-test"]);
    expect(main.items[1]).toMatchObject({ label: "Hôm nay", href: "/", badge: "NEW", inBottomBar: true });
    expect(activeKey(fromApi, "/review/")).toBe("interview");
    expect(fromApi.find((group) => group.key === "mine")!.items[0]).toMatchObject({ label: "Bảng", requiresAuth: true });
  });

  it("Given English, Then English labels and /en links", () => {
    const en = groupsFromMenu("en", getStrings("en").web.menu, api).find((group) => group.key === "main")!;
    expect(en.items[0]).toMatchObject({ label: "Interview", href: "/en/interview/" });
  });

  it("The admin group never comes from the API (nobody can hide the way back to /admin/access)", () => {
    expect(fromApi.find((group) => group.key === "admin")!.items.map((item) => item.key)).toEqual(admin.items.map((item) => item.key));
  });

  it("Given an admin viewing as a guest, Then member-only and flagged items drop out", () => {
    const items = fromApi.flatMap((group) => group.items).filter((item) => item.audience);
    const asGuest = items.filter((item) => canSee(item, [], undefined, GUEST)).map((item) => item.key);
    expect(asGuest).toEqual(["interview", "today"]);
    const asPro = items.filter((item) => canSee(item, [], { levelTest: true }, viewerOf({ permissions: [], tier: "PRO" }))).map((item) => item.key);
    expect(asPro).toEqual(["interview", "today", "level-test", "boards"]);
  });
});

describe("flagged items from /api/menu", () => {
  const api: MenuApiItem[] = [
    { key: "notebook", group: "main", labelVi: "Sổ tay", labelEn: "Notebooks", path: "/notebooks/", icon: "notebook", audience: "EVERYONE", flag: "notebook" },
    { key: "level-test", group: "main", labelVi: "Kiểm tra trình độ", labelEn: "Level test", path: "/level-test/", icon: "gauge", audience: "EVERYONE", flag: "levelTest" },
  ];
  it("Given a guest (no /api/me features) and the API listing launched flagged items, Then the sidebar shows them", () => {
    const main = groupsFromMenu("vi", getStrings("vi").web.menu, api).find((group) => group.key === "main")!;
    const visible = main.items.filter((item) => canSee(item, undefined, undefined)).map((item) => item.key);
    expect(visible).toEqual(expect.arrayContaining(["notebook", "level-test"]));
  });
  it("Given an admin viewing as a role without the flag, Then flagged API items stay hidden as before", () => {
    const main = groupsFromMenu("vi", getStrings("vi").web.menu, api).find((group) => group.key === "main")!;
    const viewer = { signedIn: true, owner: false, staff: false, max: false, pro: false };
    expect(main.items.filter((item) => canSee(item, [], {}, viewer)).map((item) => item.key)).not.toContain("notebook");
  });
});
