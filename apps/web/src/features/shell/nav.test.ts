import { describe, expect, it } from "vitest";
import { getStrings } from "@/lib/i18n";
import { activeKey, canSee, navGroups } from "./nav";

const groups = navGroups("vi", getStrings("vi").web.menu);
const admin = groups.find((group) => group.key === "admin")!;
const visibleLabels = (permissions: string[]) => admin.items.filter((item) => canSee(item, permissions)).map((item) => item.label);

describe("admin group of the main sidebar", () => {
  it("Given an owner, Then Overview then every admin section, in the admin area's order and sub-groups", () => {
    const all = ["users.read", "roles.manage", "invites.manage", "members.approve", "content.manage", "comments.moderate", "contributions.review", "newsletter.send", "audit.read", "settings.manage"];
    expect(visibleLabels(all)).toEqual(["Tổng quan", "Người dùng", "Vai trò", "Lời mời", "Nguồn người dùng", "Đơn thanh toán", "Yêu cầu Pro", "Thành viên Pro", "Gói & ưu đãi", "Bài viết & câu hỏi", "Bình luận", "Đóng góp", "Bản tin", "Cảnh báo", "Nhật ký", "Cài đặt"]);
    expect(admin.items.map((item) => item.section)).toEqual([undefined, "Người dùng", "Người dùng", "Người dùng", "Người dùng", "Pro & thanh toán", "Pro & thanh toán", "Pro & thanh toán", "Pro & thanh toán", "Nội dung", "Nội dung", "Nội dung", undefined, "Hệ thống", "Hệ thống", "Hệ thống"]);
  });

  it("Given only comments.moderate, Then Overview and Comments only", () => {
    expect(visibleLabels(["comments.moderate"])).toEqual(["Tổng quan", "Bình luận"]);
  });

  it("Given no admin permission or a guest, Then no admin item at all", () => {
    expect(visibleLabels([])).toEqual([]);
    expect(admin.items.filter((item) => canSee(item, undefined))).toEqual([]);
  });

  it("Pending-count badges sit on the five sections with waiting work", () => {
    expect(admin.items.filter((item) => item.badge).map((item) => [item.key, item.badge])).toEqual([
      ["admin-proOrders", "paymentsClaimed"],
      ["admin-proRequests", "proRequestsPending"],
      ["admin-comments", "commentsReported"],
      ["admin-contributions", "contributionsPending"],
      ["admin-alerts", "alertsOpen"],
    ]);
  });

  it("English labels and /en links", () => {
    const en = navGroups("en", getStrings("en").web.menu).find((group) => group.key === "admin")!;
    expect(en.items[0]).toMatchObject({ label: "Overview", href: "/en/admin/" });
    expect(en.items.find((item) => item.key === "admin-proOrders")).toMatchObject({ label: "Payment orders", href: "/en/admin/pro/orders/", section: "Pro & payments" });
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
    expect(mine.items.map((item) => item.key)).toEqual(["progress", "saved", "boards", "leaderboard"]);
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
  it("Given a nested admin route, Then the most specific admin item lights up", () => {
    expect(activeKey(groups, "/admin/")).toBe("admin");
    expect(activeKey(groups, "/admin/pro/orders/")).toBe("admin-proOrders");
    expect(activeKey(groups, "/admin/pro/requests")).toBe("admin-proRequests");
    expect(activeKey(groups, "/admin/comments/")).toBe("admin-comments");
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
