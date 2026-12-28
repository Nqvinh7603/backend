import { expect, test } from "@playwright/test";

// Trang giá: nút của mỗi gói nằm ngay dưới giá, trước danh sách gói; sổ tay có khối riêng dẫn tới /notebooks/.
for (const width of [390, 1440]) {
  test(`trang giá ${width}px: nút dưới giá, khối sổ tay, không cuộn ngang`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/pro/");
    const pro = page.locator('li[data-tier="pro"]');
    const action = pro.getByRole("link", { name: "Mở khoá Pro" });
    await expect(action).toHaveAttribute("href", /\/me\/pro\//);
    const [button, plans] = await Promise.all([action.boundingBox(), pro.getByRole("list", { name: "Các gói Pro" }).boundingBox()]);
    expect(button!.y + button!.height).toBeLessThanOrEqual(plans!.y);
    await expect(page.getByRole("region", { name: "Sổ tay" }).getByRole("link", { name: "Mở sổ tay" })).toHaveAttribute("href", /\/notebooks\//);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

// Chọn gói ở đầu trang: tên, giá và nút phải đổi theo gói, phần dưới không xê dịch.
test("trang giá: chọn gói nào thì giá và nút của gói đó", async ({ page }) => {
  const plan = (code: string, name: string, priceVnd: number, more: object) => ({ code, name, priceVnd, months: 1, days: 0, promo: null, lifetime: false, bonusMonths: 0, tier: "PRO", maxDiscount: null, keep: null, weekCreditVnd: null, ...more });
  const plans = [plan("PRO_7D", "Pro 7 ngày", 19_000, { months: 0, days: 7 }), plan("PRO_3M", "Pro 3 tháng", 109_000, { months: 3 }), plan("MAX_1M", "Max 1 tháng", 99_000, { tier: "MAX" }), plan("MAX_3M", "Max 3 tháng", 249_000, { months: 3, tier: "MAX" })];
  await page.route("**/api/pro/plans**", (route) => route.fulfill({ json: { plans, paymentsEnabled: true, deals: [{ planCode: "PRO_3M", priceVnd: 69_000, endsAt: null }] } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/pro/");
  const pick = page.getByRole("group", { name: "Chọn gói để xem giá và những gì gói đó mở" });
  const pitch = page.locator(".pb-pitch[data-picked]");
  const cards = page.locator(".pp-cards");
  await expect(pitch).toContainText("19.000đ");
  await expect(pitch.getByRole("link", { name: /3 tháng/ })).toHaveAttribute("href", /plan=PRO_3M/);
  const top = (await cards.boundingBox())!.y;
  await pick.getByRole("button", { name: "Pro Max", exact: true }).click();
  await expect(pitch).toContainText("99.000đ");
  await expect(pitch.getByRole("link", { name: "Chọn Pro Max" })).toHaveAttribute("href", /plan=MAX_1M/);
  await pick.getByRole("button", { name: "Miễn phí", exact: true }).click();
  await expect(pitch).toContainText("0đ");
  await expect(pitch.getByRole("link", { name: "Tạo tài khoản" })).toHaveAttribute("href", /\/signup\//);
  expect((await cards.boundingBox())!.y).toBe(top);
});

// Giá báo trước (V91: từ 01/01/2027): một dòng dưới giá của gói sắp đổi, API thôi gửi lịch thì dòng tự mất. Giá về sau HTML
// 400 ms như mạng thật, để đo cả phần xê dịch khi các dòng hiện ra.
const FROM = "2026-12-31T17:00:00Z";
const scheduled = [
  { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7, tier: "PRO" },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3, tier: "PRO", nextPriceVnd: 149_000, nextPriceFrom: FROM },
  { code: "PRO_LIFE", name: "Pro trọn đời", priceVnd: 299_000, months: 36, lifetime: true, tier: "PRO", availableUntil: FROM },
  { code: "MAX_1M", name: "Max 1 tháng", priceVnd: 99_000, months: 1, tier: "MAX", nextPriceVnd: 149_000, nextPriceFrom: FROM },
];
const changed = scheduled.filter((plan) => plan.code !== "PRO_LIFE").map((plan) => ({ ...plan, priceVnd: plan.nextPriceVnd ?? plan.priceVnd, nextPriceVnd: null, nextPriceFrom: null, availableUntil: null }));
const CHANGE = /Từ 01\/01\/2027|Ngừng bán từ/;

for (const width of [390, 1440]) {
  test(`trang giá ${width}px: giá báo trước nằm dưới giá đang bán, CLS < 0.05, không cuộn ngang`, async ({ page }) => {
    await page.route("**/api/pro/plans**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.fulfill({ json: { plans: scheduled, paymentsEnabled: true } });
    });
    await page.addInitScript(() => {
      const total = window as unknown as { __cls: number };
      total.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) total.__cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/pro/");
    const pro = page.getByRole("list", { name: "Các gói Pro", exact: true });
    await expect(pro.getByRole("listitem").filter({ hasText: "3 tháng" })).toContainText("109.000đTừ 01/01/2027: 149.000đ");
    await expect(pro.getByRole("listitem").filter({ hasText: "Trọn đời" })).toContainText("299.000đNgừng bán từ 01/01/2027");
    await expect(pro.getByRole("listitem").filter({ hasText: "7 ngày" })).not.toContainText(CHANGE);
    await expect(page.getByRole("list", { name: "Các gói Pro Max" })).toContainText("99.000đTừ 01/01/2027: 149.000đ");
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("trang giá: API đã đổi giá thì chỉ còn giá mới, không còn dòng báo trước", async ({ page }) => {
  await page.route("**/api/pro/plans**", (route) => route.fulfill({ json: { plans: changed, paymentsEnabled: true } }));
  await page.goto("/pro/");
  await expect(page.getByRole("list", { name: "Các gói Pro", exact: true })).toContainText("149.000đ");
  await expect(page.getByRole("list", { name: "Các gói Pro", exact: true })).not.toContainText("Trọn đời");
  await expect(page.locator(".pp-cards")).not.toContainText(CHANGE);
});

test("chính sách gói: bảng giá từ 01/01/2027, đơn cũ giữ giá, không cuộn ngang ở 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pro/chinh-sach/");
  // Trang dựng sẵn lúc build; API giả có thể chưa bật lúc đó, nên tải lại tới khi bản mới ra.
  const section = page.getByRole("region", { name: "Giá từ 01/01/2027" });
  await expect(async () => {
    await page.reload();
    await expect(section.getByRole("row", { name: "Pro 3 tháng 79.000đ 149.000đ" })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expect(section.getByRole("row")).toHaveCount(2);
  await expect(section).toContainText("Đơn tạo trước 01/01/2027 giữ giá lúc tạo tới khi hết hạn (24 giờ).");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

// Người đã mua: thẻ của gói đang có nói hạn và ngày cộng tiếp, nút là "Gia hạn" và vẫn bấm được (trước 26/12/2026 nút bị khoá).
for (const [name, max] of [["Pro", false], ["Pro Max", true]] as const) {
  test(`trang giá: đang có ${name} thì thẻ đó mờ đi và cho gia hạn`, async ({ page, baseURL }) => {
    const until = "2099-03-25T02:00:00Z";
    await page.context().addCookies([{ name: "SESSION", value: "valid-pro-owned", url: baseURL! }]);
    await page.route("**/api/me", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ json: { ...(await response.json()), bypass: false, max } });
    });
    await page.route("**/api/pro/plans**", (route) => route.fulfill({ json: { plans: scheduled, paymentsEnabled: true } }));
    await page.route("**/api/pro/status**", (route) =>
      route.fulfill({ json: { tier: "PRO", bypass: false, plans: scheduled, paymentsEnabled: true, entitlement: { source: "PAYMENT", expiresAt: until }, max: max ? { until, proAfter: false, proDays: 0, proLifetime: false } : null } }),
    );
    await page.goto("/pro/");
    const card = page.locator(`li[data-tier="${max ? "max" : "pro"}"]`);
    await expect(card).toHaveAttribute("data-owned", "true");
    await expect(card).toContainText("Đang dùng tới hết 25/03/2099. Mua thêm thì cộng tiếp từ 25/03/2099.");
    await expect(card.getByRole("link", { name: `Gia hạn ${name}` })).toHaveAttribute("href", /\/me\/pro\//);
    await expect(page.locator(".pp-card[data-owned]")).toHaveCount(1);
  });
}
