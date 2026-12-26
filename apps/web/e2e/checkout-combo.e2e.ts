import { expect, test, type Page } from "@playwright/test";

// Thẻ combo ở trang thanh toán so với mua rời theo giá đang bán (26/12/2026): Pro 3 tháng đang giảm còn 59.000đ thì mua rời rẻ hơn, thẻ
// không được ghi "Tiết kiệm". API giả, không phụ thuộc ngày hôm nay. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const plans = [
  { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7, tier: "PRO" },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3, tier: "PRO" },
  { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199_000, months: 12, tier: "PRO" },
];

async function checkout(page: Page, { proVnd, path = "/me/pro/" }: { proVnd: number; path?: string }) {
  const separateVnd = proVnd + 99_000;
  const combo = { code: "COMBO_3M_NB_ALL", name: path.startsWith("/en") ? "Pro 3 months + all notebooks" : "Pro 3 tháng + trọn bộ sổ tay", priceVnd: 179_000, months: 3, separateProVnd: proVnd, separateVnd, savingVnd: Math.max(0, separateVnd - 179_000) };
  await page.context().addCookies([{ name: "SESSION", value: "valid-member-1", domain: "localhost", path: "/" }]);
  await page.route("**/api/**", async (route) => {
    const api = new URL(route.request().url()).pathname;
    if (api === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER", features: {} } });
    // bypass (quản trị): trang không tự tạo đơn, ở đây chỉ cần danh sách gói.
    if (api === "/api/pro/status") return route.fulfill({ json: { tier: "MEMBER", bypass: true, entitlement: null, request: null, paymentsEnabled: true, autoConfirm: true, plans, combo, order: null } });
    if (api.startsWith("/api/pro/vouchers/")) return route.fulfill({ json: { code: api.split("/").pop(), plans: plans.map(({ code, priceVnd }) => ({ plan: code, regularVnd: priceVnd, promoVnd: null, voucherVnd: null, finalVnd: code === "PRO_3M" ? proVnd : priceVnd, applied: code === "PRO_3M" && proVnd < priceVnd ? "voucher" : "none", error: code === "PRO_3M" ? null : "voucher_plan" })) } });
    if (api === "/api/pro/orders") return route.fulfill({ json: [] });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto(`${path}?voucher=TET20`);
  await expect(page.locator("#pro-voucher-status")).toContainText("TET20");
  return page.getByRole("radio", { name: /Pro 3 tháng \+|Pro 3 months \+/ });
}

for (const width of [390, 1243]) {
  test(`${width}px: Pro đang giảm thì thẻ combo nói mua rời rẻ hơn, không ghi tiết kiệm`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const [path, line] of [["/me/pro/", "Hôm nay mua rời chỉ 158.000đ, rẻ hơn 21.000đ."], ["/en/me/pro/", "Today the two cost 158.000đ bought separately, 21.000đ less."]]) {
      const combo = await checkout(page, { proVnd: 59_000, path });
      await expect(combo).toContainText(line);
      await expect(combo).toContainText("179.000đ");
      await expect(combo).not.toContainText(/Tiết kiệm|Save/);
      await expect(combo.locator("s")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      // Thẻ đưa vào giữa màn hình: thanh dưới của điện thoại không che.
      if (SHOTS) {
        await combo.evaluate((element) => element.scrollIntoView({ block: "center" }));
        await page.screenshot({ path: `${SHOTS}/combo-${width}-${path.startsWith("/en") ? "en" : "vi"}.png` });
      }
    }
  });
}

test("Pro giá thường: thẻ combo ghi đúng số tiết kiệm và giá gạch", async ({ page }) => {
  const combo = await checkout(page, { proVnd: 109_000 });
  await expect(combo).toContainText("Tiết kiệm 29k");
  await expect(combo.locator("s")).toHaveText("208.000đ");
  await expect(combo).not.toContainText("mua rời");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/combo-saving.png`, fullPage: true });
});
