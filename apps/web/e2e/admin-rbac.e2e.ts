import { expect, test, type Page } from "@playwright/test";
import { mockApi, users, type Me, type MockOptions } from "./mock-api";

const TAB_NAMES = ["Người dùng", "Lời mời", "Đóng góp", "Vai trò", "Cài đặt", "Nhật ký"];

async function openAdmin(page: Page, baseURL: string | undefined, options: MockOptions) {
  const state = await mockApi(page, baseURL!, options);
  await page.goto("/admin/");
  return state;
}

const tabs = (page: Page) => page.getByRole("tablist").getByRole("tab");
const rolesTable = (page: Page) => page.getByRole("table").first();

test.describe("tab gating by permission", () => {
  test("Given the owner, Then every admin tab and the sidebar item are shown", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner });
    await expect(tabs(page)).toHaveText(TAB_NAMES);
    await expect(page.getByRole("link", { name: "Quản trị" }).first()).toBeVisible();
  });

  test("Given a custom role with only contributions.review, Then only Contributions is shown", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.reviewer });
    await expect(tabs(page)).toHaveText(["Đóng góp"]);
    await expect(page.getByText("Vì sao HashMap không thread-safe?")).toBeVisible();
    await expect(page.getByRole("link", { name: "Quản trị" }).first()).toBeVisible();
  });

  test("Given a member without admin permissions, Then no sidebar item and a clear message", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.member });
    await expect(page.getByText("Tài khoản của bạn chưa có quyền quản trị nào.", { exact: false })).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Quản trị" })).toHaveCount(0);
  });

  test("Given only roles.assign, Then the Roles tab is read-only", async ({ page, baseURL }) => {
    const assigner: Me = { ...users.admin, id: 20, permissions: ["roles.assign"] };
    await openAdmin(page, baseURL, { me: assigner });
    await expect(tabs(page)).toHaveText(["Vai trò"]);
    await expect(page.getByText("Bạn chỉ xem được vai trò.", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tạo vai trò" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Sửa / })).toHaveCount(0);
  });
});

test.describe("admin cannot pick OWNER/ADMIN", () => {
  test("Users and Invites role selects only list roles ranked below ADMIN", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.admin });
    // Hàng của biên tập viên (hạng 50) đổi được; hàng ADMIN và OWNER chỉ hiện chữ.
    await page.getByRole("combobox", { name: "Vai trò: Nguyễn Thị Phương Thảo" }).click();
    await expect(page.getByRole("option")).toHaveText(["Biên tập viên", "Người duyệt cộng đồng (tình nguyện viên khu vực miền Trung)", "Thành viên"]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("combobox", { name: /Vai trò: Trần Thị Quản Trị/ })).toHaveCount(0);

    await page.getByRole("tab", { name: "Lời mời" }).click();
    await page.getByRole("combobox", { name: "Vai trò" }).click();
    await expect(page.getByRole("option")).toHaveText(["Biên tập viên", "Người duyệt cộng đồng (tình nguyện viên khu vực miền Trung)", "Thành viên"]);
  });

  test("Role dialog rank is capped at 79 for an admin", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.admin });
    await page.getByRole("tab", { name: "Vai trò" }).click();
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
    await openAdmin(page, baseURL, { me: manager });
    await expect(tabs(page)).toHaveText(["Đóng góp", "Vai trò"]);
    await page.getByRole("tab", { name: "Vai trò" }).click();
    await page.getByRole("button", { name: "Tạo vai trò" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("checkbox", { name: "Xem danh sách người dùng" })).toBeDisabled();
    await expect(dialog.getByRole("checkbox", { name: "Duyệt đóng góp của người đọc" })).toBeEnabled();
    await expect(dialog.getByText("Bạn không có quyền này nên không cấp được.")).toHaveCount(8);
  });
});

test.describe("role CRUD", () => {
  test("Owner creates a role; it appears in the list and the matrix", async ({ page, baseURL }) => {
    const state = await openAdmin(page, baseURL, { me: users.owner });
    await page.getByRole("tab", { name: "Vai trò" }).click();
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
    await openAdmin(page, baseURL, { me: users.owner });
    await page.getByRole("tab", { name: "Vai trò" }).click();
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
    const state = await openAdmin(page, baseURL, { me: users.owner });
    await page.getByRole("tab", { name: "Vai trò" }).click();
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
    const state = await openAdmin(page, baseURL, { me: users.owner });
    await page.getByRole("tab", { name: "Vai trò" }).click();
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
    await openAdmin(page, baseURL, { me: users.owner });
    await page.getByRole("tab", { name: "Vai trò" }).click();
    await page.getByRole("button", { name: /^Xoá Người duyệt cộng đồng/ }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByRole("button", { name: "Huỷ" })).toBeFocused();
    await dialog.getByRole("button", { name: "Xoá vai trò", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rolesTable(page).getByText("COMMUNITY_REVIEWER")).toHaveCount(0);
  });

  test("Delete shows the server's ProblemDetail when invites are pending", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner, pendingInviteRoles: ["COMMUNITY_REVIEWER"] });
    await page.getByRole("tab", { name: "Vai trò" }).click();
    await page.getByRole("button", { name: /^Xoá Người duyệt cộng đồng/ }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Xoá vai trò", exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Role COMMUNITY_REVIEWER has pending invites; revoke them first");
  });

  test("Delete is blocked with an explanation while the role has members", async ({ page, baseURL }) => {
    const state = await mockApi(page, baseURL!, { me: users.owner });
    state.roles.find((role) => role.key === "COMMUNITY_REVIEWER")!.members = 2;
    await page.goto("/admin/");
    await page.getByRole("tab", { name: "Vai trò" }).click();
    await page.getByRole("button", { name: /^Xoá Người duyệt cộng đồng/ }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByText("Vai trò này còn 2 thành viên.", { exact: false })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Xoá vai trò", exact: true })).toBeDisabled();
  });

  test("Create shows the server's ProblemDetail on 403", async ({ page, baseURL }) => {
    await openAdmin(page, baseURL, { me: users.owner });
    await page.route("**/api/admin/roles", (route) =>
      route.request().method() === "POST" ? route.fulfill({ status: 403, contentType: "application/problem+json", body: JSON.stringify({ status: 403, detail: "You cannot grant permissions you do not hold: [audit.read]" }) }) : route.fallback(),
    );
    await page.getByRole("tab", { name: "Vai trò" }).click();
    await page.getByRole("button", { name: "Tạo vai trò" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Tên hiển thị").fill("Kiểm toán");
    await dialog.getByRole("textbox", { name: "Khoá", exact: true }).fill("AUDITOR");
    await dialog.getByRole("button", { name: "Tạo vai trò" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("You cannot grant permissions you do not hold: [audit.read]");
    await expect(dialog.getByLabel("Tên hiển thị")).toHaveValue("Kiểm toán");
  });
});
