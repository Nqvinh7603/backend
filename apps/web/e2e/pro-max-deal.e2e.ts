import { expect, test, type Page } from "@playwright/test";

// Max 1 tháng đang tự giảm còn 49.000đ (24/12/2026): mọi lối mời Max phải mở đúng gói đó, và ô mã ở trang thanh toán không nhận vơ rằng
// giá Max là nhờ mã của gói Pro. API giả, không phụ thuộc ngày hôm nay. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const ENDS = "2099-12-27T17:00:00Z";
const plans = [
  { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7, tier: "PRO" },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3, tier: "PRO" },
  { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199_000, months: 12, tier: "PRO" },
  { code: "MAX_1M", name: "Max 1 tháng", priceVnd: 99_000, months: 1, tier: "MAX" },
  { code: "MAX_3M", name: "Max 3 tháng", priceVnd: 249_000, months: 3, tier: "MAX" },
];
const paid: Record<string, number> = { PRO_7D: 19_000, PRO_3M: 59_000, PRO_12M: 199_000, MAX_1M: 49_000, MAX_3M: 249_000 };
const quote = (code: string) => ({
  code,
  plans: plans.map((plan) => ({ plan: plan.code, regularVnd: plan.priceVnd, promoVnd: null, voucherVnd: null, finalVnd: paid[plan.code], applied: paid[plan.code] < plan.priceVnd ? "voucher" : "none", error: plan.code === "PRO_3M" ? null : "voucher_plan" })),
});
const order = (plan: string) => {
  const item = plans.find(({ code }) => code === plan)!;
  return { code: "SRABCDE", plan, planName: item.name, amountVnd: paid[plan], regularPriceVnd: item.priceVnd, promo: false, months: item.months, days: item.days ?? 0, status: "PENDING", tier: item.tier, createdAt: "2026-12-13T08:00:00Z", expiresAt: "2099-01-01T00:00:00Z", qrPayload: "00020101021238570010A000000727012700069704220113VQRQAABBCCDD0208QRIBFTTA53037045405900005802VN62110807SRABCDE6304ABCD", transferContent: "SRABCDE", bank: { name: "MB", account: "000", holder: "SR" } };
};

async function member(page: Page, tier: "MEMBER" | "PRO") {
  let open: ReturnType<typeof order> | null = null;
  await page.context().addCookies([{ name: "SESSION", value: "valid-member-1", domain: "localhost", path: "/" }]);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const entitlement = tier === "PRO" ? { source: "PAYMENT", expiresAt: "2099-03-15T17:00:00Z" } : null;
    if (path === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier, features: {} } });
    if (path === "/api/pro/status") return route.fulfill({ json: { tier, bypass: false, entitlement, request: null, paymentsEnabled: true, autoConfirm: true, maxVisible: true, plans, order: open } });
    if (path === "/api/pro/plans") return route.fulfill({ json: { plans, paymentsEnabled: true, deals: [{ planCode: "PRO_3M", priceVnd: 59_000, endsAt: ENDS }, { planCode: "MAX_1M", priceVnd: 49_000, endsAt: ENDS }] } });
    if (path.startsWith("/api/pro/vouchers/")) return route.fulfill({ json: quote(path.split("/").pop()!) });
    if (path === "/api/pro/orders" && request.method() === "POST") return route.fulfill({ json: (open = order(JSON.parse(request.postData() ?? "{}").plan)) });
    if (path === "/api/pro/orders") return route.fulfill({ json: [] });
    return route.fulfill({ json: {} });
  });
}
const shot = async (page: Page, name: string) => void (SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })));

test("trang giá: nút của cột Max mở gói Max đang giảm, không phải gói 3 tháng giá đầy đủ", async ({ page }) => {
  await member(page, "MEMBER");
  await page.goto("/pro/");
  const max = page.locator(".pp-cards > *").filter({ has: page.getByRole("list", { name: "Các gói Pro Max" }) });
  await expect(max).toContainText("49.000đ");
  await expect(max.getByRole("link", { name: "Chọn Pro Max" })).toHaveAttribute("href", /plan=MAX_1M$/);
});

for (const width of [390, 1440]) {
  test(`thanh toán ${width}px: đổi sang Max thì ô mã nói mã của gói nào`, async ({ page }) => {
    await member(page, "MEMBER");
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/me/pro/?voucher=TET20");
    const status = page.locator("#pro-voucher-status");
    await expect(status).toHaveText("Mã TET20 hợp lệ. Giá dưới đây đã tính mã.");
    await page.getByRole("tab", { name: "Max · Thực chiến" }).click();
    const max1 = page.getByRole("radio", { name: /Max 1 tháng/ });
    await expect(max1).toHaveAttribute("aria-checked", "true");
    // Giảm nhờ ưu đãi riêng của gói, không phải nhờ mã trong ô.
    await expect(max1).toContainText("Giảm 51%");
    await expect(max1).not.toContainText("Mã giảm");
    await expect(status).toHaveText("Mã TET20 dùng cho Pro 3 tháng. Gói đang chọn đã giảm sẵn, không cần mã.");
    await shot(page, `code-${width}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("thành viên Pro trả phí: thẻ mời Max ở trang thanh toán ghi gói đang giảm và số tiền thật", async ({ page }) => {
  await member(page, "PRO");
  await page.goto("/me/pro/?voucher=TET20");
  await expect(page.getByText("Lên Pro Max 1 tháng, 49.000đ").first()).toBeVisible();
  await expect(page.getByText(/Lên Pro Max 3 tháng/)).toHaveCount(0);
  await shot(page, "steer");
});
