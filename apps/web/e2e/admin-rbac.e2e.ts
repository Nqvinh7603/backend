import { expect, test, type Page } from "@playwright/test";
import { mockApi, users, type Me, type MockOptions } from "./mock-api";

const NAV_NAMES = ["Tổng quan", "Người dùng", "Vai trò", "Lời mời", "Đơn thanh toán", "Yêu cầu Pro", "Thành viên Pro", "Gói & ưu đãi", "Bài viết & câu hỏi", "Bình luận", "Đóng góp", "Bản tin", "Cảnh báo", "Nhật ký", "Cài đặt"];

async function openAdmin(page: Page, baseURL: string | undefined, options: MockOptions, path = "/admin/") {
  const state = await mockApi(page, baseURL!, options);
  await page.goto(path);
  return state;
}

// Nhóm Quản trị trong sidebar chính (từ lg; cấu hình Desktop Chrome rộng 1280). Tên mục, bỏ ô số việc đang chờ.
const sidebar = (page: Page) => page.getByRole("complementary", { name: "Điều hướng chính" });
const navItems = (page: Page) => sidebar(page).locator("#nav-group-admin").getByRole("link");
const navNames = async (page: Page) => {
  await expect(navItems(page).first()).toBeVisible();
  return navItems(page).locator("> span:first-of-type").allInnerTexts();
};
const summaryRequests = (state: { requests: { path: string }[] }) => state.requests.filter((request) => request.path === "/admin/summary").length;
const rolesTable = (page: Page) => page.getByRole("table").first();

test.describe("tab gating by permission", () => {
  test("Given the owner, Then every admin tab and the sidebar item are shown", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner });
    await expect(navItems(page)).toHaveCount(NAV_NAMES.length);
    expect(await navNames(page)).toEqual(NAV_NAMES);
    await expect(sidebar(page).getByRole("button", { name: "Quản trị" })).toBeVisible();
    // Menu mục cũ trong trang đã bỏ: sidebar chính là nơi duy nhất.
    await expect(page.getByRole("navigation", { name: "Mục quản trị" })).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Chuyển mục" })).toHaveCount(0);
  });

  test("Given a custom role with only contributions.review, Then only Contributions is shown", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.reviewer }, "/admin/contributions/");
    await expect(navItems(page)).toHaveCount(2);
    expect(await navNames(page)).toEqual(["Tổng quan", "Đóng góp"]);
    await expect(navItems(page).filter({ hasText: "Đóng góp" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("Vì sao HashMap không thread-safe?")).toBeVisible();
  });

  test("Given a member without admin permissions, Then no sidebar item and a clear message", async ({ page, baseURL }) => {
    const state = await openAdmin(page, baseURL, { me: users.member });
    await expect(page.getByText("Tài khoản của bạn chưa có quyền quản trị nào.", { exact: false })).toBeVisible();
    await expect(sidebar(page).getByRole("button", { name: "Quản trị" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Quản trị" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Tổng quan" })).toHaveCount(0);
    // Người không có quyền quản trị không gọi /api/admin/summary.
    expect(summaryRequests(state)).toBe(0);
  });

  test("Given only roles.assign, Then the Roles tab is read-only", async ({ page, baseURL }) => {
    const assigner: Me = { ...users.admin, id: 20, permissions: ["roles.assign"] };
    await openAdmin(page, baseURL, { me: assigner }, "/admin/roles/");
    await expect(navItems(page)).toHaveCount(2);
    await expect(page.getByText("Bạn chỉ xem được vai trò.", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tạo vai trò" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Sửa / })).toHaveCount(0);
  });
});

test.describe("admin cannot pick OWNER/ADMIN", () => {
  test("Users and Invites role selects only list roles ranked below ADMIN", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.admin }, "/admin/users/");
    // Hàng của biên tập viên (hạng 50) đổi được; hàng ADMIN và OWNER chỉ hiện chữ.
    await page.getByRole("combobox", { name: "Vai trò: Nguyễn Thị Phương Thảo" }).click();
    await expect(page.getByRole("option")).toHaveText(["Biên tập viên", "Người duyệt cộng đồng (tình nguyện viên khu vực miền Trung)", "Thành viên"]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("combobox", { name: /Vai trò: Trần Thị Quản Trị/ })).toHaveCount(0);

    await navItems(page).filter({ hasText: "Lời mời" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Lời mời" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Vai trò", exact: true })).toBeEnabled();
    await page.getByRole("combobox", { name: "Vai trò", exact: true }).click();
    await expect(page.getByRole("option")).toHaveText(["Biên tập viên", "Người duyệt cộng đồng (tình nguyện viên khu vực miền Trung)", "Thành viên"]);
  });

  test("Role dialog rank is capped at 79 for an admin", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.admin }, "/admin/roles/");
    // ADMIN và OWNER không có nút Sửa/Xoá với một ADMIN.
    await expect(page.getByRole("button", { name: "Sửa Admin" })).toHaveCount(0);
    await page.getByRole("button", { name: "Tạo vai trò" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("slider")).toHaveAttribute("aria-valuemax", "79");
    await expect(dialog.getByText("Từ 0 tới 79", { exact: false })).toBeVisible();
    await dialog.getByLabel("Tên hiển thị").fill("Siêu quyền");
    await dialog.getByRole("textbox", { name: "Khoá", exact: true }).fill("SUPER");
    await dialog.getByRole("spinbutton").fill("85");
    await dialog.getByRole("button", { name: "Tạo vai trò" }).click();
    await expect(dialog.getByText("Hạng phải là số nguyên trong khoảng cho phép.")).toBeVisible();
  });

  test("Permissions the actor lacks are disabled with a reason", async ({ page, baseURL }) => {
    const manager: Me = { id: 30, email: "m@example.com", name: "M", role: { key: "MANAGER", name: "Manager", rank: 60 }, permissions: ["roles.manage", "contributions.review"] };
    await openAdmin(page, baseURL, { me: manager }, "/admin/roles/");
    expect(await navNames(page)).toEqual(["Tổng quan", "Vai trò", "Đóng góp"]);
    await page.getByRole("button", { name: "Tạo vai trò" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("checkbox", { name: "Xem danh sách người dùng" })).toBeDisabled();
    await expect(dialog.getByRole("checkbox", { name: "Duyệt đóng góp của người đọc" })).toBeEnabled();
    await expect(dialog.getByText("Bạn không có quyền này nên không cấp được.")).toHaveCount(8);
  });
});

test.describe("role CRUD", () => {
  test("Owner creates a role; it appears in the list and the matrix", async ({ page, baseURL }) => {
    const state = await openAdmin(page, baseURL, { me: users.owner }, "/admin/roles/");
    await page.getByRole("button", { name: "Tạo vai trò" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Tên hiển thị").fill("Người viết");
    await dialog.getByRole("textbox", { name: "Khoá", exact: true }).fill("writer 2");
    await expect(dialog.getByRole("textbox", { name: "Khoá", exact: true })).toHaveValue("WRITER_2");
    await dialog.getByRole("spinbutton").fill("40");
    await dialog.getByRole("checkbox", { name: "Sửa nội dung (dành sẵn)" }).click();
    await dialog.getByRole("button", { name: "Tạo vai trò" }).click();
    await expect(dialog).toHaveCount(0);
    expect(state.requests.find((request) => request.method === "POST")?.body).toEqual({ key: "WRITER_2", name: "Người viết", description: "", rank: 40, permissions: ["content.edit"] });
    await expect(rolesTable(page).getByText("Người viết")).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Người viết" })).toBeVisible();
  });

  test("Client validation: bad and duplicate keys", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner }, "/admin/roles/");
    await page.getByRole("button", { name: "Tạo vai trò" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Tên hiển thị").fill("X");
    await dialog.getByRole("textbox", { name: "Khoá", exact: true }).fill("9X");
    await dialog.getByRole("button", { name: "Tạo vai trò" }).click();
    await expect(dialog.getByText("Bắt đầu bằng chữ in hoa", { exact: false })).toBeVisible();
    await dialog.getByRole("textbox", { name: "Khoá", exact: true }).fill("EDITOR");
    await expect(dialog.getByText("Đã có vai trò dùng khoá này.")).toBeVisible();
  });

  test("Owner edits a custom role", async ({ page, baseURL }) => {
    const state = await openAdmin(page, baseURL, { me: users.owner }, "/admin/roles/");
    await page.getByRole("button", { name: /^Sửa Người duyệt cộng đồng/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("textbox", { name: "Khoá", exact: true })).toHaveCount(0);
    await dialog.getByLabel("Tên hiển thị").fill("Người duyệt");
    await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
    await expect(dialog).toHaveCount(0);
    expect(state.requests.find((request) => request.method === "PATCH")?.path).toBe("/admin/roles/4");
    await expect(rolesTable(page).getByText("Người duyệt", { exact: true })).toBeVisible();
  });

  test("Owner edits ADMIN permissions but not its rank", async ({ page, baseURL }) => {
    const state = await openAdmin(page, baseURL, { me: users.owner }, "/admin/roles/");
    await expect(page.getByRole("button", { name: "Sửa Owner" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sửa Member" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Xoá Admin" })).toHaveCount(0);
    await page.getByRole("button", { name: "Sửa Admin" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("spinbutton")).toBeDisabled();
    await expect(dialog.getByText("Hạng của vai trò hệ thống cố định.")).toBeVisible();
    await dialog.getByRole("checkbox", { name: "Xem nhật ký quản trị" }).click();
    await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
    await expect(dialog).toHaveCount(0);
    const patch = state.requests.find((request) => request.method === "PATCH")!.body as Record<string, unknown>;
    expect(patch.rank).toBeUndefined();
    expect(patch.permissions).not.toContain("audit.read");
  });

  test("Owner deletes an unused custom role", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner }, "/admin/roles/");
    await page.getByRole("button", { name: /^Xoá Người duyệt cộng đồng/ }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByRole("button", { name: "Huỷ" })).toBeFocused();
    await dialog.getByRole("button", { name: "Xoá vai trò", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rolesTable(page).getByText("COMMUNITY_REVIEWER")).toHaveCount(0);
  });

  test("Delete shows the server's ProblemDetail when invites are pending", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner, pendingInviteRoles: ["COMMUNITY_REVIEWER"] }, "/admin/roles/");
    await page.getByRole("button", { name: /^Xoá Người duyệt cộng đồng/ }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Xoá vai trò", exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Role COMMUNITY_REVIEWER has pending invites; revoke them first");
  });

  test("Delete is blocked with an explanation while the role has members", async ({ page, baseURL }) => {
    const state = await mockApi(page, baseURL!, { me: users.owner });
    state.roles.find((role) => role.key === "COMMUNITY_REVIEWER")!.members = 2;
    await page.goto("/admin/roles/");
    await page.getByRole("button", { name: /^Xoá Người duyệt cộng đồng/ }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByText("Vai trò này còn 2 thành viên.", { exact: false })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Xoá vai trò", exact: true })).toBeDisabled();
  });

  test("Create shows the server's ProblemDetail on 403", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner }, "/admin/roles/");
    await page.route("**/api/admin/roles", (route) =>
      route.request().method() === "POST" ? route.fulfill({ status: 403, contentType: "application/problem+json", body: JSON.stringify({ status: 403, detail: "You cannot grant permissions you do not hold: [audit.read]" }) }) : route.fallback(),
    );
    await page.getByRole("button", { name: "Tạo vai trò" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Tên hiển thị").fill("Kiểm toán");
    await dialog.getByRole("textbox", { name: "Khoá", exact: true }).fill("AUDITOR");
    await dialog.getByRole("button", { name: "Tạo vai trò" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("You cannot grant permissions you do not hold: [audit.read]");
    await expect(dialog.getByLabel("Tên hiển thị")).toHaveValue("Kiểm toán");
  });
});

test.describe("grouped admin area", () => {
  test("Given an owner, Then the overview shows action cards linking to pre-filtered sections", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner });
    await expect(page.getByRole("heading", { level: 1, name: "Tổng quan" })).toBeVisible();
    await page.getByRole("link", { name: /3 đơn chờ xác nhận/ }).click();
    await expect(page).toHaveURL(/\/admin\/pro\/orders\/\?status=PAID_CLAIMED$/);
    await expect(page.getByRole("heading", { level: 1, name: "Đơn thanh toán" })).toBeVisible();
    await expect(page.getByText("SR7KQ2M")).toBeVisible();
  });

  test("Given only comments.moderate, Then only Overview and Comments, and other sections say no access", async ({ page, baseURL }) => {
    const state = await openAdmin(page, baseURL, { me: users.moderator });
    expect(await navNames(page)).toEqual(["Tổng quan", "Bình luận"]);
    // Ô số việc đang chờ đi cùng mục trong sidebar; cả sidebar và Tổng quan đọc chung một request.
    await expect(navItems(page).filter({ hasText: "Bình luận" })).toContainText("5 việc đang chờ");
    await expect(navItems(page).filter({ hasText: "Tổng quan" })).toHaveAttribute("aria-current", "page");
    expect(summaryRequests(state)).toBe(1);
    await expect(page.getByRole("link", { name: /5 bình luận bị báo cáo/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Con số chính" })).toHaveCount(0);
    await page.goto("/admin/pro/orders/");
    await expect(page.getByText("Tài khoản của bạn không có quyền vào mục này.")).toBeVisible();
  });

  test("Old ?tab= links land on the section URL", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner }, "/admin/?tab=roles");
    await expect(page).toHaveURL(/\/admin\/roles\/$/);
  });

  test("Nested routes light up their own sidebar item", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner }, "/admin/pro/orders/");
    await expect(navItems(page).filter({ hasText: "Đơn thanh toán" })).toHaveAttribute("aria-current", "page");
    await expect(navItems(page).filter({ hasText: "Tổng quan" })).not.toHaveAttribute("aria-current", "page");
    await expect(navItems(page).filter({ hasText: "Đơn thanh toán" })).toContainText("3 việc đang chờ");
    await navItems(page).filter({ hasText: "Cảnh báo" }).click();
    await expect(page).toHaveURL(/\/admin\/alerts\/$/);
    await expect(page.getByRole("heading", { level: 1, name: "Cảnh báo" })).toBeVisible();
    await expect(navItems(page).filter({ hasText: "Cảnh báo" })).toHaveAttribute("aria-current", "page");
  });

  test("Given a collapsed sidebar, Then a single Quản trị icon opens the overview", async ({ page, baseURL }) => {
    await page.addInitScript(() => localStorage.setItem("sidebar", "collapsed"));
    await openAdmin(page, baseURL, { me: users.owner }, "/admin/comments/");
    const links = sidebar(page).getByRole("link", { name: /Quản trị/ });
    await expect(links).toHaveCount(1);
    await expect(links).toHaveAttribute("title", "Quản trị");
    await expect(links).toHaveAttribute("aria-current", "page");
    await expect(sidebar(page).getByRole("link", { name: "Bình luận" })).toHaveCount(0);
    await links.click();
    await expect(page).toHaveURL(/\/admin\/$/);
  });

  test("On a phone, the drawer lists the admin sections and navigates", async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAdmin(page, baseURL, { me: users.owner });
    await expect(page.getByRole("combobox", { name: "Chuyển mục" })).toHaveCount(0);
    await page.getByRole("button", { name: "Mở menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Điều hướng di động" });
    await expect(drawer.getByRole("link", { name: /Đơn thanh toán/ })).toContainText("3 việc đang chờ");
    await drawer.getByRole("link", { name: /Bình luận/ }).click();
    await expect(page).toHaveURL(/\/admin\/comments\/$/);
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Bình luận" })).toBeVisible();
  });
});
