import { expect, test, type Page } from "@playwright/test";
import { ALL_PERMISSIONS, mockApi, users, type Me, type MockOptions } from "./mock-api";

// Khu quản trị từ 06/12/2026 (features/admin/sections.ts): chín mục ở sidebar, các trang con là hàng tab trong đầu trang.
const NAV_NAMES = ["Tổng quan", "Người dùng", "Đơn hàng", "Khoá học", "Nội dung", "Kiểm tra trình độ", "Email", "Phân quyền", "Cài đặt"];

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
// Hàng tab trong đầu trang của một mục (Nội dung, Cài đặt…): mỗi tab là một link.
const areaTabs = (page: Page, area: string) => page.getByRole("navigation", { name: `Các mục của ${area}` }).getByRole("link");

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

  test("Given a custom role with only contributions.review, Then only Content is shown, with the tabs that permission opens", async ({ page, baseURL }) => {
    // Link cũ /admin/contributions/ về bảng Nội dung, lọc sẵn đóng góp.
    await openAdmin(page, baseURL, { me: users.reviewer }, "/admin/contributions/");
    await expect(page).toHaveURL(/\/admin\/content\/\?type=contribution$/);
    await expect(navItems(page)).toHaveCount(2);
    expect(await navNames(page)).toEqual(["Tổng quan", "Nội dung"]);
    await expect(navItems(page).filter({ hasText: "Nội dung" })).toHaveAttribute("aria-current", "page");
    // Trạng thái nội dung cần content.manage nên không có tab.
    await expect(areaTabs(page, "Nội dung")).toHaveText([/^Bình luận & đóng góp/, /^Góp ý & báo lỗi/]);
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
    // Link cũ /admin/users/ về bảng Người dùng; ô đổi vai trò nằm trong ngăn chi tiết của từng người (bấm dòng).
    await openAdmin(page, baseURL, { me: users.admin }, "/admin/users/");
    await expect(page).toHaveURL(/\/admin\/people\/$/);
    const row = (name: string) => page.getByRole("row", { name: `Mở chi tiết ${name}` });
    const sheet = (name: string) => page.getByRole("dialog", { name });
    // Biên tập viên (hạng 50) đổi được; chủ site và chính mình (ADMIN) thì ngăn không có ô vai trò.
    await row("Nguyễn Thị Phương Thảo").click();
    await sheet("Nguyễn Thị Phương Thảo").getByRole("combobox", { name: "Vai trò: Nguyễn Thị Phương Thảo" }).click();
    await expect(page.getByRole("option")).toHaveText(["Biên tập viên", "Người duyệt cộng đồng (tình nguyện viên khu vực miền Trung)", "Thành viên"]);
    await page.keyboard.press("Escape");
    for (const name of [users.owner.name, users.admin.name]) {
      await row(name).click();
      await expect(sheet(name)).toBeVisible();
      await expect(sheet(name).getByText("Vai trò", { exact: true })).toBeVisible();
      await expect(page.getByRole("combobox", { name: /^Vai trò: / })).toHaveCount(0);
    }
    await page.keyboard.press("Escape");

    // Lời mời là một tab của Cài đặt.
    await navItems(page).filter({ hasText: "Cài đặt" }).click();
    await areaTabs(page, "Cài đặt").filter({ hasText: "Lời mời" }).click();
    await expect(page).toHaveURL(/\/admin\/settings\/access\/$/);
    await expect(page.getByRole("heading", { level: 1, name: "Cài đặt" })).toBeVisible();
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
    await expect(page).toHaveURL(/\/admin\/access\/roles\/$/);
    expect(await navNames(page)).toEqual(["Tổng quan", "Nội dung", "Phân quyền"]);
    await page.getByRole("button", { name: "Tạo vai trò" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("checkbox", { name: "Xem danh sách người dùng" })).toBeDisabled();
    await expect(dialog.getByRole("checkbox", { name: "Duyệt đóng góp của người đọc" })).toBeEnabled();
    // Mọi quyền trong danh mục mà người này không giữ đều có dòng giải thích.
    await expect(dialog.getByText("Bạn không có quyền này nên không cấp được.")).toHaveCount(ALL_PERMISSIONS.length - manager.permissions.length);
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
    // Tìm theo đường dẫn: trang còn gửi các POST khác (đếm lượt vào, nhịp online).
    expect(state.requests.find((request) => request.method === "POST" && request.path === "/admin/roles")?.body).toEqual({ key: "WRITER_2", name: "Người viết", description: "", rank: 40, permissions: ["content.edit"] });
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
  test("Given an owner, Then the overview lists what is waiting, each row linking to the pre-filtered table", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner });
    await expect(page.getByRole("heading", { level: 1, name: "Tổng quan" })).toBeVisible();
    // Việc cần làm: mỗi dòng một loại việc, ngữ cảnh là dòng đầu đang chờ, nút dẫn tới bảng đã lọc.
    const todo = page.getByRole("region", { name: "Việc cần làm" }).getByRole("listitem");
    const claimed = todo.filter({ hasText: "3 đơn báo đã chuyển" });
    await expect(claimed).toContainText("SR7KQ2M");
    await expect(todo.filter({ hasText: "2 yêu cầu Pro chờ duyệt" })).toBeVisible();
    // Chủ site có đủ quyền nên thấy cả số chính, phễu và hoạt động (người kiểm duyệt ở test dưới thì không).
    await expect(page.getByText("Doanh thu tháng")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Phễu 7 ngày" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hoạt động hôm nay" })).toBeVisible();
    await claimed.getByRole("link", { name: "Xác nhận" }).click();
    await expect(page).toHaveURL(/\/admin\/orders\/\?kind=order&status=action$/);
    await expect(page.getByRole("heading", { level: 1, name: "Đơn hàng" })).toBeVisible();
    await expect(page.getByRole("row", { name: /SR7KQ2M/ })).toBeVisible();
    // Đơn còn chờ chuyển khoản không phải việc cần xử lý.
    await expect(page.getByRole("row", { name: /SRZ5N1C/ })).toHaveCount(0);
  });

  test("Given only comments.moderate, Then only Overview and Content, and other sections say no access", async ({ page, baseURL }) => {
    const state = await openAdmin(page, baseURL, { me: users.moderator });
    expect(await navNames(page)).toEqual(["Tổng quan", "Nội dung"]);
    // Ô số việc đang chờ đi cùng mục trong sidebar; cả sidebar và Tổng quan đọc chung một request.
    await expect(navItems(page).filter({ hasText: "Nội dung" })).toContainText("5 việc đang chờ");
    await expect(navItems(page).filter({ hasText: "Tổng quan" })).toHaveAttribute("aria-current", "page");
    expect(summaryRequests(state)).toBe(1);
    await expect(page.getByRole("region", { name: "Việc cần làm" }).getByRole("listitem")).toHaveText([/5 bình luận bị báo cáo/]);
    // Số chính, phễu và hoạt động cần quyền khác (users.read, members.approve): không có khối nào.
    await expect(page.getByText("Doanh thu tháng")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Phễu 7 ngày" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Hoạt động hôm nay" })).toHaveCount(0);
    await page.goto("/admin/orders/");
    await expect(page.getByText("Tài khoản của bạn không có quyền vào mục này.")).toBeVisible();
  });

  test("Old ?tab= links land on the section URL", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner }, "/admin/?tab=roles");
    await expect(page).toHaveURL(/\/admin\/access\/roles\/$/);
    await expect(areaTabs(page, "Phân quyền & tính năng").filter({ hasText: "Vai trò" })).toHaveAttribute("aria-current", "page");
  });

  test("Nested routes light up the sidebar item of their section", async ({ page, baseURL }) => {
    // Cảnh báo là một tab của Cài đặt: mục Cài đặt sáng, ô số là việc đang chờ của cả mục.
    await openAdmin(page, baseURL, { me: users.owner }, "/admin/settings/alerts/");
    await expect(navItems(page).filter({ hasText: "Cài đặt" })).toHaveAttribute("aria-current", "page");
    await expect(navItems(page).filter({ hasText: "Tổng quan" })).not.toHaveAttribute("aria-current", "page");
    await expect(navItems(page).filter({ hasText: "Cài đặt" })).toContainText("1 việc đang chờ");
    await expect(areaTabs(page, "Cài đặt").filter({ hasText: "Cảnh báo hệ thống" })).toHaveAttribute("aria-current", "page");
    // Đơn báo đã chuyển (3) và yêu cầu Pro chờ duyệt (2) cộng thành ô số của Đơn hàng.
    await expect(navItems(page).filter({ hasText: "Đơn hàng" })).toContainText("5 việc đang chờ");
    await navItems(page).filter({ hasText: "Đơn hàng" }).click();
    await expect(page).toHaveURL(/\/admin\/orders\/$/);
    await expect(page.getByRole("heading", { level: 1, name: "Đơn hàng" })).toBeVisible();
    await expect(navItems(page).filter({ hasText: "Đơn hàng" })).toHaveAttribute("aria-current", "page");
    await expect(navItems(page).filter({ hasText: "Cài đặt" })).not.toHaveAttribute("aria-current", "page");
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
    await expect(drawer.getByRole("link", { name: /Đơn hàng/ })).toContainText("5 việc đang chờ");
    await drawer.getByRole("link", { name: /Nội dung/ }).click();
    await expect(page).toHaveURL(/\/admin\/content\/$/);
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Nội dung" })).toBeVisible();
  });
});
