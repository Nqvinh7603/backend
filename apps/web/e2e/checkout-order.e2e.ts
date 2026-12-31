import { expect, test, type Page } from "@playwright/test";

// Đơn chỉ có khi người mua bấm "Đặt hàng" ở giỏ hàng (31/12/2026): mở trang và đổi gói không tạo đơn; đặt hàng thì một đơn, mã QR
// vào tầm mắt; xem gói khác thì đơn cũ còn nguyên; trả xong hay tải lại trang không sinh thêm đơn. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const plans = [
  { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7, tier: "PRO" },
  { code: "PRO_1M", name: "Pro 1 tháng", priceVnd: 45_000, months: 1, tier: "PRO" },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3, tier: "PRO" },
  { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 149_000, months: 12, tier: "PRO" },
  { code: "PRO_LIFE", name: "Pro trọn đời", priceVnd: 299_000, months: 36, lifetime: true, tier: "PRO" },
  { code: "MAX_1M", name: "Max 1 tháng", priceVnd: 79_000, months: 1, tier: "MAX" },
];
const orderOf = (plan: string) => {
  const item = plans.find(({ code }) => code === plan)!;
  return { code: `SR${plan.replace("_", "")}`, plan, planName: item.name, amountVnd: item.priceVnd, regularPriceVnd: item.priceVnd, promo: false, months: item.months, days: item.days ?? 0, status: "PENDING", tier: item.tier, createdAt: "2026-12-13T08:00:00Z", expiresAt: "2099-01-01T00:00:00Z", qrPayload: "00020101021238570010A000000727012700069704220113VQRQAABBCCDD0208QRIBFTTA53037045405900005802VN62110807SRABCDE6304ABCD", accountName: "STEELREED", memo: `SR${plan}` };
};

async function open(page: Page, baseURL: string, path: string) {
  const state = { created: [] as string[], order: null as ReturnType<typeof orderOf> | null, isLifetime: false };
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const p = new URL(request.url()).pathname;
    if (p === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER", features: {} } });
    if (p === "/api/pro/status") return route.fulfill({ json: { tier: "MEMBER", bypass: false, lifetime: state.isLifetime, entitlement: state.isLifetime ? { source: "PAYMENT", expiresAt: null } : null, request: null, paymentsEnabled: true, autoConfirm: true, maxVisible: true, plans, order: state.order } });
    if (p.startsWith("/api/pro/vouchers/")) return route.fulfill({ json: { code: p.split("/").pop(), plans: [] } });
    if (p === "/api/pro/orders" && request.method() === "POST") {
      const { plan } = JSON.parse(request.postData() ?? "{}") as { plan: string };
      state.created.push(plan);
      return route.fulfill({ json: (state.order = orderOf(plan)) });
    }
    if (p === "/api/pro/orders") return route.fulfill({ json: [] });
    return route.fulfill({ json: {} });
  });
  await page.goto(path);
  return state;
}
const qr = (page: Page) => page.getByRole("img", { name: /QR/ }).first();
// Trong màn hình thôi chưa đủ: thanh menu dưới ở điện thoại từng che mất nút. Điểm giữa nút phải thuộc về chính nút.
async function expectReachable(page: Page) {
  await expect(payButton(page)).toBeInViewport({ ratio: 1 });
  await expect.poll(() => payButton(page).evaluate((button) => {
    const box = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  })).toBe(true);
}
const payButton = (page: Page) => page.getByRole("button", { name: "Xem lại đơn và đặt hàng" });
// Giỏ hàng: tích đồng ý rồi đặt.
async function placeOrder(page: Page) {
  await page.getByRole("checkbox", { name: /đồng ý/ }).click();
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();
}

for (const width of [390, 1243, 1440, 1920]) {
  test(`${width}px: xem và đổi gói không tạo đơn, đặt hàng ở giỏ mới có một đơn`, async ({ page, baseURL }) => {
    await page.emulateMedia({ colorScheme: width === 1440 ? "dark" : "light", reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 844 });
    const state = await open(page, baseURL!, "/me/pro/");
    await expectReachable(page);
    await page.getByRole("radio", { name: /Pro 12 tháng/ }).click();
    await page.getByRole("tab", { name: /Max/ }).click();
    await page.getByRole("tab", { name: /Pro/ }).first().click();
    await page.getByRole("radio", { name: /Pro 1 tháng/ }).click();
    await expectReachable(page);
    expect(state.created).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/order-pick-${width}.png` });
    await payButton(page).click();
    await expect(page).toHaveURL(/\/cart\/$/);
    await expect(page.getByRole("heading", { name: "Pro 1 tháng" })).toBeVisible();
    expect(state.created).toEqual([]);
    await placeOrder(page);
    await expect(qr(page)).toBeInViewport();
    expect(state.created).toEqual(["PRO_1M"]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/order-qr-${width}.png` });

    await page.getByRole("radio", { name: /Pro 3 tháng/ }).click();
    await expect(qr(page)).toHaveCount(0);
    await expectReachable(page);
    await page.getByRole("radio", { name: /Pro 1 tháng/ }).click();
    await expect(qr(page)).toBeVisible();
    expect(state.created).toEqual(["PRO_1M"]);
  });
}

test("đến từ nút mua (?plan=): qua giỏ hàng, một đơn; trả xong hay tải lại trang không sinh đơn mới", async ({ page, baseURL }) => {
  const state = await open(page, baseURL!, "/me/pro/?plan=PRO_LIFE");
  await placeOrder(page);
  await expect(qr(page)).toBeVisible();
  expect(state.created).toEqual(["PRO_LIFE"]);
  state.order = null;
  state.isLifetime = true;
  await page.reload();
  await expect(page.locator("#pro-plans")).toBeVisible();
  await expect(qr(page)).toHaveCount(0);
  expect(state.created).toEqual(["PRO_LIFE"]);
});

test("mở lại trang khi đơn đang chờ rồi tiền về: màn đã trả, không có đơn thứ hai", async ({ page, baseURL }) => {
  const state = await open(page, baseURL!, "/me/pro/?plan=PRO_LIFE");
  await placeOrder(page);
  await expect(qr(page)).toBeVisible();
  // Bấm lại link mua khi đơn còn mở: tới thẳng mã QR, không đặt lại.
  await page.goto("/me/pro/?plan=PRO_LIFE");
  await expect(qr(page)).toBeVisible();
  state.order = null;
  state.isLifetime = true;
  await expect(qr(page)).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(1_000);
  expect(state.created).toEqual(["PRO_LIFE"]);
});
