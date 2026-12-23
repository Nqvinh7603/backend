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
