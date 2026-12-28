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
    expect(visibleLabels(all)).toEqual(["Tổng quan", "Người dùng", "Đơn hàng", "Khoá học", "Nội dung", "Email", "Phân quyền", "Cài đặt"]);
    expect(admin.items.map((item) => item.href)).toEqual(["/admin/", "/admin/people/", "/admin/orders/", "/admin/courses/", "/admin/content/", "/admin/level-test/", "/admin/email/", "/admin/access/", "/admin/settings/"]);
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

const MAIN = ["roadmap", "exercises", "interview", "course", "posts", "notebook", "pro"];
const itemsOf = (key: "main" | "mine") => groups.find((group) => group.key === key)!.items;

describe("main group: seven entries in learning order (28/12/2026)", () => {
  it("Given a guest or a member, Then the same entries in this order, with labels and links in both languages", () => {
    expect(itemsOf("main").map((item) => [item.key, item.label, item.href])).toEqual([
      ["roadmap", "Lộ trình", "/roadmap/"],
      ["exercises", "Luyện tập", "/practice/"],
      ["interview", "Phỏng vấn", "/interview/"],
      ["course", "Khoá học", "/courses/"],
      ["posts", "Thư viện", "/posts/"],
      ["notebook", "Sổ tay", "/notebooks/"],
      ["pro", "Gói Pro", "/pro/"],
    ]);
    expect(itemsOf("main").some((item) => item.requiresAuth)).toBe(false);
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "main")!;
    expect(en.items.map((item) => item.key)).toEqual(MAIN);
    expect(en.items[1]).toMatchObject({ label: "Practice", href: "/en/practice/" });
  });

  it("Given the static menu, Then Notebooks shows only when the notebook flag is on", () => {
    const notebook = itemsOf("main").find((item) => item.key === "notebook")!;
    expect(canSee(notebook, undefined, undefined)).toBe(false);
    expect(canSee(notebook, [], { notebook: true })).toBe(true);
  });

  it("Given a phone, Then the bottom bar has four entries and leaves room for More", () => {
    expect(itemsOf("main").filter((item) => item.inBottomBar).map((item) => item.key)).toEqual(["roadmap", "exercises", "interview", "posts"]);
    expect(itemsOf("mine").some((item) => item.inBottomBar)).toBe(false);
  });

  it.each([
    ["/interview/quiz/", "interview"],
    ["/interview/ai/", "interview"],
    ["/notebooks/java-core/", "notebook"],
    ["/vocab/phrases/", "posts"],
    ["/book/database/", "posts"],
    ["/tags/kafka/", "posts"],
    ["/practice/", "exercises"],
    ["/practice/sql/", "exercises"],
    ["/practice/sample/review-pr/", "exercises"],
    ["/project/", "exercises"],
    ["/architecture/cache-aside/", "exercises"],
    ["/review-pr/order-list-endpoint/", "exercises"],
    ["/incident-labs/checkout-pool-exhaustion/", "exercises"],
    ["/aws-labs/s3-versioning/", "exercises"],
    ["/thu-thach/", "exercises"],
    ["/level-test/r/abc234xyz9kq/", "interview"],
    ["/roadmap/interview/", "interview"],
    ["/jd/", "interview"],
    ["/learn/vong-lap-for/", "roadmap"],
    ["/courses/git/", "course"],
    ["/resources/", "posts"],
    ["/pro/", "pro"],
    ["/me/pro/", "pro"],
  ])("Given %s, which has no entry of its own, Then %s lights up", (path, key) => {
    expect(activeKey(groups, path)).toBe(key);
  });

  it.each(["/", "/contribute/", "/leaderboard/", "/me/invite/", "/me/ide/"])("Given %s, reached from the footer, the logo or the account menu, Then no entry lights up", (path) => {
    expect(activeKey(groups, path)).toBeUndefined();
  });
});

describe("mine group", () => {
  it("Given a member, Then only their own things, each behind sign-in", () => {
    expect(itemsOf("mine").map((item) => item.key)).toEqual(["progress", "plan", "garden", "saved", "boards", "projects"]);
    expect(itemsOf("mine").every((item) => item.requiresAuth)).toBe(true);
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "mine")!;
    expect(en.items.find((item) => item.key === "boards")).toMatchObject({ label: "My boards", href: "/en/me/boards/" });
  });

  it("Given the pet garden is not open yet, Then only a session with its flag sees the entry, and never while viewing as another role", () => {
    const garden = itemsOf("mine").find((item) => item.key === "garden")!;
    expect(canSee(garden, [], {})).toBe(false);
    expect(canSee(garden, [], { petGarden: true })).toBe(true);
    const row: MenuApiItem = { key: "garden", group: "mine", labelVi: "Vườn linh thú", labelEn: "Pet garden", path: "/me/garden/", icon: "paw-print", audience: "MEMBER", flag: "petGarden" };
    const fromApi = groupsFromMenu("vi", getStrings("vi").web.menu, [row]).find((group) => group.key === "mine")!.items[0];
    expect(fromApi).toMatchObject({ href: "/me/garden/", icon: garden.icon, feature: "petGarden" });
    expect(canSee(fromApi, [], undefined)).toBe(true);
    expect(canSee(fromApi, [], undefined, viewerOf({ permissions: [], tier: "PRO" }, true))).toBe(false);
    expect(activeKey(groups, "/me/garden/")).toBe("garden");
  });

  it("Given a board or dossier page, Then its own item lights up, not Progress or Practice", () => {
    expect(activeKey(groups, "/me/boards/42/")).toBe("boards");
    expect(activeKey(groups, "/me/projects/7/questions/")).toBe("projects");
    // "/project" (Luyện tập) không khớp "/projects/try/" chỉ vì trùng tiền tố chữ.
    expect(activeKey(groups, "/projects/try/")).toBe("projects");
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
  });

  it("Given /me sub-pages without their own item, Then Progress lights only on /me itself", () => {
    expect(activeKey(groups, "/me/")).toBe("progress");
    expect(activeKey(groups, "/me")).toBe("progress");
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
    expect(main.items[1]).toMatchObject({ label: "Hôm nay", href: "/", badge: "NEW" });
    expect(activeKey(fromApi, "/review/")).toBe("interview");
    expect(fromApi.find((group) => group.key === "mine")!.items[0]).toMatchObject({ label: "Bảng", requiresAuth: true });
  });

  it("Given Notebooks in the API menu, Then its pages light up that item, not Posts", () => {
    const shown = groupsFromMenu("vi", getStrings("vi").web.menu, [
      { key: "posts", group: "main", labelVi: "Bài viết", labelEn: "Posts", path: "/posts/", icon: "library-big", audience: "EVERYONE" },
      { key: "notebook", group: "main", labelVi: "Sổ tay", labelEn: "Notebooks", path: "/notebooks/", icon: "notebook-pen", audience: "EVERYONE", flag: "notebook" },
    ]);
    expect(activeKey(shown, "/notebooks/java-core/")).toBe("notebook");
    expect(activeKey(shown, "/vocab/")).toBe("posts");
  });

  it("Given the menu before V88 (web deployed first), Then Practice keeps the row's label and link and still lights up", () => {
    const old = groupsFromMenu("vi", getStrings("vi").web.menu, [{ key: "exercises", group: "main", labelVi: "Bài tập", labelEn: "Exercises", path: "/project/", icon: "code", audience: "EVERYONE" }]);
    expect(old[0].items[0]).toMatchObject({ label: "Bài tập", href: "/project/" });
    expect(activeKey(old, "/practice/")).toBe("exercises");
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
