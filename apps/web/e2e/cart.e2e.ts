import { expect, test, type Page } from "@playwright/test";

// Giỏ hàng /cart/ (31/12/2026): khách xem trọn đơn trước khi đăng nhập, sửa được đơn, phải tích đồng ý mới đặt; link mua cũ đi qua giỏ.
// SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const plans = [
  { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7, tier: "PRO" },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 149_000, months: 3, tier: "PRO" },
  { code: "MAX_3M", name: "Max 3 tháng", priceVnd: 349_000, months: 3, tier: "MAX" },
];
// Bảng giá công khai: đúng số của scripts/mock-session-api.mjs, vì HTML có thể đã mang giá từ đó.
const publicPlans = [{ code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 79_000, months: 3, promo: { priceVnd: 49_000, remaining: 100, endsAt: null } }, { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199_000, months: 12, promo: null }, { code: "MAX_1M", name: "Pro Max 1 tháng", priceVnd: 99_000, months: 1, promo: null, tier: "MAX" }];
const books = [{ id: "all", plan: "NB_ALL", name: "Trọn bộ 7 sổ tay", priceVnd: 99_000 }, { id: "java-core", plan: "NB_JAVA_CORE", name: "Sổ tay Java Core", priceVnd: 29_000 }];
const total = (page: Page) => page.locator("[data-cart-total]");
const consent = (page: Page) => page.getByRole("checkbox", { name: /đồng ý|agree/ });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function mock(page: Page, { signedIn = false, status = {} as object } = {}) {
  const calls: { path: string; body: unknown }[] = [];
  let order: object | null = null;
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/me") return signedIn ? route.fulfill({ json: { id: 9, email: "member@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER", features: {} } }) : route.fulfill({ status: 401, json: {} });
    if (path === "/api/pro/plans") return route.fulfill({ json: { plans: publicPlans, combo: null, deals: [] } });
    if (path === "/api/notebooks/catalog") return route.fulfill({ json: { notebooks: [books[1]], combo: books[0], paymentsEnabled: true } });
    if (path === "/api/pro/status") return route.fulfill({ json: { tier: "MEMBER", bypass: false, entitlement: null, request: null, paymentsEnabled: true, autoConfirm: true, plans, order, ...status } });
    if (path.startsWith("/api/pro/vouchers/")) {
      const code = path.split("/").pop();
      if (code !== "TET20") return route.fulfill({ status: 404, json: { error: "voucher_invalid" } });
      return route.fulfill({ json: { code, plans: plans.map((plan) => ({ plan: plan.code, regularVnd: plan.priceVnd, promoVnd: null, voucherVnd: plan.code === "PRO_3M" ? 119_000 : null, finalVnd: plan.code === "PRO_3M" ? 119_000 : plan.priceVnd, applied: plan.code === "PRO_3M" ? "voucher" : "none", error: plan.code === "PRO_3M" ? null : "voucher_plan" })) } });
    }
    if (request.method() === "POST" && path.endsWith("/orders")) {
      calls.push({ path, body: JSON.parse(request.postData() ?? "{}") });
      order = { code: "SRTEST1", plan: path.includes("notebooks") ? "NB_JAVA_CORE" : "PRO_3M", planName: "Pro 3 tháng", amountVnd: 119_000, months: 3, status: "PENDING", tier: "PRO", createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString(), qrPayload: "00020101021238570010A00000072701270006970422011300000000000000208QRIBFTTA53037045802VN6304ABCD", memo: "SRTEST1" };
      return route.fulfill({ status: 201, json: order });
    }
    if (path === "/api/me/notifications/unread") return route.fulfill({ json: { unread: 0 } });
    return route.fulfill({ json: path === "/api/pro/orders" ? [] : {} });
  });
  return calls;
}
const signIn = (page: Page, baseURL: string) => page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);

for (const [width, theme, lang] of [[390, "light", ""], [390, "dark", ""], [1243, "light", ""], [1440, "dark", ""], [1440, "light", "/en"], [1920, "light", ""]] as const) {
  test(`${width}px ${theme} ${lang || "vi"}: khách mở link mua thấy trọn đơn, chưa tích thì chưa đặt được`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width, height: 900 });
    const calls = await mock(page);
    await page.goto(`${lang}/me/pro/?plan=PRO_3M`);
    await expect(page).toHaveURL(new RegExp(`${lang}/cart/$`));
    await expect(total(page)).toHaveText("49.000đ");
    for (const label of lang ? ["Unit price", "Quantity", "Delivery method", "Delivery time", "Duration", "Payment method", "Terms of sale", "Type", "Change or cancel", "Seller"] : ["Đơn giá", "Số lượng", "Cách giao hàng", "Thời gian giao hàng", "Thời hạn sử dụng", "Khuyến mãi", "Cách thanh toán", "Điều kiện giao dịch", "Loại", "Thuế", "Phí giao hàng", "Chi phí khác", "Đổi, huỷ đơn", "Người bán"]) await expect(page.locator("dt").filter({ hasText: new RegExp(`^${label}$`) }).first()).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    // Logo tải xong rồi mới chụp; cuộn tới bảng so sánh thì khung tiền đang dính không được đè lên thẻ gói nào.
    await page.locator("#cart-compare").scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector("#cart-compare")!.scrollIntoView());
    const compareBox = (await page.getByRole("region", { name: lang ? "Pro or Pro Max?" : "Pro hay Pro Max?" }).boundingBox())!;
    const totalBox = (await page.locator("section[aria-labelledby=cart-total]").boundingBox())!;
    expect(totalBox.y + totalBox.height).toBeLessThanOrEqual(compareBox.y);
    await page.evaluate(() => window.scrollTo(0, 0));
    if (SHOTS) await page.waitForTimeout(800);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/cart-${width}-${theme}${lang.replace("/", "-")}.png`, fullPage: true });
    const submit = page.getByRole("button", { name: lang ? "Sign in to place the order" : "Đăng nhập để đặt hàng" });
    await submit.click();
    await expect(page.locator("#cart-consent-error")).toBeVisible();
    await expect(page).toHaveURL(/\/cart\/$/);
    await consent(page).click();
    await submit.click();
    await expect(page).toHaveURL(new RegExp(`${lang}/login/\\?next=${encodeURIComponent(`${lang}/cart/?plan=PRO_3M`)}$`));
    expect(calls).toEqual([]);
  });
}

test("đổi món, bỏ món, icon trên thanh đầu trang theo giỏ", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mock(page);
  await page.goto("/cart/");
  await expect(page.getByRole("heading", { name: "Giỏ hàng đang trống" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Giỏ hàng", exact: true })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/cart-empty.png`, fullPage: true });
  await page.goto("/cart/?plan=PRO_3M");
  await expect(page.getByRole("link", { name: "Giỏ hàng, có 1 món" })).toBeVisible();
  await page.getByRole("button", { name: "Sửa đơn, chọn món khác" }).click();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/cart-change.png`, fullPage: true });
  await page.locator("#cart-picker").getByRole("button", { name: /Pro 12 tháng/ }).click();
  await expect(page.locator("#cart-picker")).toHaveCount(0);
  await expect(total(page)).toHaveText("199.000đ");
  await page.reload();
  await expect(total(page)).toHaveText("199.000đ");
  await page.getByRole("button", { name: "Xoá khỏi giỏ" }).click();
  await expect(page.getByRole("heading", { name: "Giỏ hàng đang trống" })).toBeVisible();
  await expect(page.getByText("Đã xoá Pro 12 tháng khỏi giỏ.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Giỏ hàng", exact: true })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/cart-removed.png`, fullPage: true });
  await expect(page.getByRole("button", { name: "Hoàn tác" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(total(page)).toHaveText("199.000đ");
  await expect(page.getByRole("link", { name: "Giỏ hàng, có 1 món" })).toBeVisible();
});

test("đổi thời hạn và gói ngay trong đơn; bảng so sánh đổi được món; đổi món thì phải đồng ý lại", async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, baseURL!);
  await mock(page, { signedIn: true });
  await page.goto("/cart/?plan=PRO_3M&voucher=TET20");
  await expect(total(page)).toHaveText("119.000đ");
  await consent(page).click();
  await page.getByRole("radio", { name: /^7 ngày/ }).check();
  await expect(total(page)).toHaveText("19.000đ");
  await expect(consent(page)).not.toBeChecked();
  // Phím mũi tên đi tiếp trong nhóm, con trỏ không bị mất khi giá đổi.
  await page.keyboard.press("ArrowRight");
  await expect(total(page)).toHaveText("119.000đ");
  await expect(page.getByRole("radio", { name: /^3 tháng/ })).toBeFocused();
  await page.getByRole("radio", { name: "Pro Max", exact: true }).check();
  await expect(total(page)).toHaveText("349.000đ");
  const table = page.getByRole("region", { name: "Pro hay Pro Max?" });
  await expect(table).toContainText("Đang chọn");
  await expect(table).toContainText("Bớt 230.000đ");
  await table.getByRole("button", { name: "Chọn Pro 3 tháng" }).click();
  await expect(total(page)).toHaveText("119.000đ");
  await expect(table).toContainText("Thêm 230.000đ");
});

for (const [width, query] of [[390, "notebook=java-core"], [390, "plan=MAX_1M"], [1243, "notebook=java-core"], [1440, "plan=MAX_1M"]] as const) {
  test(`${width}px ${query}: bảng so sánh không làm trang cuộn ngang`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await mock(page);
    await page.goto(`/cart/?${query}`);
    await expect(page.locator("#cart-compare")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/cart-compare-${width}-${query.split("=")[1]}.png`, fullPage: true });
  });
}

test("đăng nhập xong: ô vẫn tích, mã được trừ, đặt hàng tạo đúng một đơn rồi hiện mã QR, giỏ trống", async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mock(page);
  await page.goto("/cart/?plan=PRO_3M&voucher=TET20");
  await expect(page.getByText("Mã TET20 sẽ được kiểm")).toBeVisible();
  await consent(page).click();
  await page.getByRole("button", { name: "Đăng nhập để đặt hàng" }).click();
  await expect(page).toHaveURL(/\/login\//);
  const next = new URL(page.url()).searchParams.get("next")!;
  await signIn(page, baseURL!);
  await page.unrouteAll();
  const calls = await mock(page, { signedIn: true });
  await page.goto(next);
  await expect(total(page)).toHaveText("119.000đ");
  await expect(page.getByText("Mã TET20, giảm 20%")).toBeVisible();
  await expect(consent(page)).toBeChecked();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/cart-member.png`, fullPage: true });
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();
  await expect(page.getByRole("img", { name: /QR/ }).first()).toBeInViewport();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/cart-qr.png` });
  expect(calls).toEqual([{ path: "/api/pro/orders", body: { plan: "PRO_3M", locale: "vi", voucher: "TET20" } }]);
  await expect(page.getByRole("link", { name: "Giỏ hàng", exact: true })).toBeVisible();
});

test("sổ tay đi cùng đường; mã sai thì nói rõ và bỏ được", async ({ page, baseURL }) => {
  await signIn(page, baseURL!);
  const calls = await mock(page, { signedIn: true });
  await page.goto("/cart/?plan=PRO_3M&voucher=SAIMA");
  await expect(page.locator("#cart-voucher-status")).toHaveText("Mã không tồn tại hoặc đã bị tắt.");
  await expect(total(page)).toHaveText("149.000đ");
  await page.getByRole("button", { name: "Bỏ mã" }).click();
  await expect(page.locator("#cart-voucher-status")).toHaveText("");
  await page.goto("/cart/?notebook=java-core");
  await expect(total(page)).toHaveText("29.000đ");
  await consent(page).click();
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();
  await expect.poll(() => calls).toEqual([{ path: "/api/notebooks/java-core/orders", body: { locale: "vi" } }]);
});
