import { expect, test, type Page } from "@playwright/test";

// Menu tài khoản (ảnh đại diện) và mục Vườn linh thú trong sidebar, với API giả. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const MENU = [
  { key: "interview", group: "main", labelVi: "Phỏng vấn", labelEn: "Interview", path: "/interview/", icon: "messages-square", badge: null, audience: "EVERYONE", flag: null },
  { key: "progress", group: "mine", labelVi: "Tiến độ", labelEn: "Progress", path: "/me/", icon: "trending-up", badge: null, audience: "EVERYONE", flag: null },
  { key: "plan", group: "mine", labelVi: "Lộ trình ôn", labelEn: "Prep plan", path: "/me/plan/", icon: "calendar-check", badge: null, audience: "MEMBER", flag: null },
];
const GARDEN = { key: "garden", group: "mine", labelVi: "Vườn linh thú", labelEn: "Pet garden", path: "/me/garden/", icon: "paw-print", badge: null, audience: "MEMBER", flag: "petGarden" };

type Who = "owner" | "member" | "max";

async function as(page: Page, baseURL: string, who: Who, theme = "light") {
  const isOwner = who === "owner";
  await page.context().addCookies([{ name: "SESSION", value: isOwner ? "valid-pet-owner-1" : "valid-plain-1", url: baseURL }]);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().resourceType() === "eventsource") return route.fulfill({ contentType: "text/event-stream", body: "" });
    if (path === "/api/me")
      return route.fulfill({
        json: {
          id: 9,
          email: "nguyen.thi.phuong.thao.backend@example.com",
          name: "Nguyễn Thị Phương Thảo",
          role: isOwner ? { key: "OWNER", name: "Owner", rank: 100 } : { key: "MEMBER", name: "Member", rank: 10 },
          permissions: [],
          tier: who === "member" ? "MEMBER" : "PRO",
          bypass: isOwner,
          max: who !== "member",
          features: { petGarden: isOwner },
        },
      });
    if (path === "/api/menu") return route.fulfill({ json: { items: isOwner ? [...MENU, GARDEN] : MENU } });
    if (path === "/api/progress") return route.fulfill({ json: { version: 1, data: null } });
    if (path === "/api/me/notifications/unread") return route.fulfill({ json: { count: 0, unread: 0 } });
    return route.fulfill({ json: {} });
  });
  const cards = Object.fromEntries(Array.from({ length: 5 }, (_, index) => [`q:${index}`, { box: 1, due: Date.now() + (index < 3 ? -86_400_000 : 172_800_000), at: 1 }]));
  await page.addInitScript(
    ([store, value]) => {
      localStorage.setItem("theme", value);
      if (!localStorage.getItem("vinhnq-progress")) localStorage.setItem("vinhnq-progress", store);
    },
    [JSON.stringify({ version: 1, nodes: {}, reading: {}, cards }), theme] as const,
  );
}

async function openMenu(page: Page, locale = "vi") {
  await page.getByRole("button", { name: locale === "vi" ? "Tài khoản" : "Account", exact: true }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

test("Given the owner, When opening the account menu, Then learning, plan, one row of roles and sign out, and the garden opens", async ({ page, baseURL }) => {
  await as(page, baseURL!, "owner");
  await page.goto("/me/garden/");
  const entry = page.locator("aside").getByRole("link", { name: "Vườn linh thú" });
  await expect(entry).toHaveAttribute("aria-current", "page");
  await expect(entry).toHaveAttribute("href", "/me/garden/");

  const menu = await openMenu(page);
  await expect(menu.getByRole("menuitem")).toHaveText([/^Tiến độ/, "Vườn linh thú3 cây chín", "Bảng xếp hạng", "Gói của tôi", "Lịch sử mua hàng", /^Mời bạn bè/, "Plugin IntelliJ / VS Code", "Đăng xuất"]);
  const tops = await menu.getByRole("menuitemradio").evaluateAll((roles) => roles.map((role) => Math.round(role.getBoundingClientRect().top)));
  expect(tops).toHaveLength(4);
  expect(new Set(tops).size).toBe(1);

  await menu.getByRole("menuitemradio", { name: "Pro Max" }).click();
  await expect(page.getByText("Đang xem như Pro Max")).toBeVisible();
  await expect(page.locator("aside").getByRole("link", { name: "Vườn linh thú" })).toHaveCount(0);
});

test("Given a member, Then no garden and no roles, and the plan row offers the upgrade; a Pro Max member reads Pro Max", async ({ page, baseURL }) => {
  await as(page, baseURL!, "member");
  await page.goto("/interview/");
  const menu = await openMenu(page);
  await expect(menu.getByRole("menuitem", { name: /Gói của tôi/ })).toContainText("Nâng cấp");
  await expect(menu.getByText("Vườn linh thú")).toHaveCount(0);
  await expect(menu.getByRole("menuitemradio")).toHaveCount(0);
  await expect(page.locator("aside").getByRole("link", { name: "Vườn linh thú" })).toHaveCount(0);

  await page.unrouteAll();
  await as(page, baseURL!, "max");
  await page.reload();
  await expect((await openMenu(page)).getByText("Pro Max", { exact: true })).toBeVisible();
});

for (const width of [360, 390, 1243, 1440, 1920]) {
  test(`Given ${width}px, Then the account menu fits the screen, light and dark, vi and en`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 860 });
    for (const [locale, theme] of [["vi", "light"], ["en", "dark"]] as const) {
      await page.unrouteAll();
      await as(page, baseURL!, "owner", theme);
      await page.goto(locale === "vi" ? "/interview/" : "/en/interview/");
      const menu = await openMenu(page, locale);
      const fit = await menu.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const wide = [element, ...element.querySelectorAll("[role^=menuitem]")].filter((node) => node.scrollWidth > node.clientWidth);
        return { isInside: box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, wide: wide.length };
      });
      expect(fit).toEqual({ isInside: true, wide: 0 });
      if (SHOTS) {
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/account-${width}-${theme}.png` });
      }
    }
  });
}

const ORDERS = [
  { code: "SRPAID1", plan: "PRO_3M", planName: "Pro 3 tháng", tier: "PRO", months: 3, amountVnd: 109_000, regularPriceVnd: 149_000, status: "CONFIRMED", createdAt: "2026-12-20T03:00:00Z", confirmedAt: "2026-12-20T03:02:00Z" },
  { code: "SRWAIT2", plan: "NB_ALL", planName: "Trọn bộ 7 cuốn sổ tay", tier: "NOTEBOOK", months: 0, amountVnd: 99_000, regularPriceVnd: 99_000, status: "PENDING", createdAt: "2026-12-21T03:00:00Z" },
];

test("Given a member with orders, When opening purchase history from the menu, Then each order shows with its receipt or payment link", async ({ page, baseURL }) => {
  await as(page, baseURL!, "member");
  await page.route("**/api/pro/orders?**", (route) => route.fulfill({ json: ORDERS }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/interview/");
  await (await openMenu(page)).getByRole("menuitem", { name: "Lịch sử mua hàng" }).click();
  await expect(page).toHaveURL(/\/me\/orders\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Lịch sử mua hàng" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "SRWAIT2" }).getByRole("link", { name: "Thanh toán tiếp" })).toHaveAttribute("href", "/me/pro/#pro-pay");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orders-390.png` });
  // Đơn chưa trả cũng xem lại được đủ nội dung đã đồng ý lúc đặt (Luật Thương mại điện tử 2025, Điều 12 khoản 3).
  await page.getByRole("listitem").filter({ hasText: "SRWAIT2" }).getByRole("button", { name: "Xem đơn" }).click();
  for (const label of ["Hàng hoá, dịch vụ", "Số lượng", "Cách giao hàng", "Khuyến mãi", "Thuế", "Phí giao hàng", "Tổng cộng", "Cách thanh toán"]) await expect(page.getByRole("dialog").getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog").getByText("Dùng mãi, mua một lần")).toBeVisible();
  if (SHOTS) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/order-detail.png` });
  }
  await page.keyboard.press("Escape");
  await page.getByRole("listitem").filter({ hasText: "SRPAID1" }).getByRole("button", { name: "Biên nhận" }).click();
  await expect(page.getByRole("dialog")).toContainText("SRPAID1");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("Given a member without orders, Then purchase history says so and leads to the plans", async ({ page, baseURL }) => {
  await as(page, baseURL!, "member");
  await page.route("**/api/pro/orders?**", (route) => route.fulfill({ json: [] }));
  await page.goto("/me/orders/");
  await expect(page.getByText("Bạn chưa có đơn nào.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Xem các gói" })).toHaveAttribute("href", "/pro/");
});
