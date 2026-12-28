import { expect, test, type Page, type Route } from "@playwright/test";

// Niềm tin ở trang thanh toán /me/pro/ và /pro/ với API giả: số thật (số dưới 20 bị ẩn), gói 7 ngày "Thử trước" cho người
// chưa từng trả tiền, "Đã trừ 19k từ gói 7 ngày" khi nâng cấp trong 7 ngày, khối "Thanh toán thế nào" cạnh QR, câu hỏi
// thường gặp, và câu hỏi một chạm khi rời trang sau khi thấy QR (gửi checkout_exit_reason rồi đi tiếp).
// Khổ 375/1440/1920, sáng và tối, không cuộn ngang. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const WIDTHS = [375, 1440, 1920];

const plans = (weekCredit: boolean) => [
  { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19000, months: 0, days: 7, tier: "PRO" },
  { code: "PRO_1M", name: "Pro 1 tháng", priceVnd: 49000, months: 1, tier: "PRO" },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109000, months: 3, tier: "PRO", ...(weekCredit ? { weekCreditVnd: 19000, promo: { priceVnd: 90000, remaining: 1, until: "2026-12-20T00:00:00Z", limited: false, personal: true } } : {}) },
  { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199000, months: 12, tier: "PRO" },
];

function order(weekCredit: boolean) {
  return {
    code: "SRABCDE",
    plan: "PRO_3M",
    planName: "Pro 3 tháng",
    amountVnd: weekCredit ? 90000 : 109000,
    regularPriceVnd: 109000,
    promo: false,
    months: 3,
    days: 0,
    status: "PENDING",
    createdAt: "2026-12-13T08:00:00Z",
    expiresAt: "2099-01-01T00:00:00Z",
    qrPayload: "00020101021238570010A000000727012700069704220113VQRQAABBCCDD0208QRIBFTTA53037045405900005802VN62110807SRABCDE6304ABCD",
    accountName: "STEELREED",
    memo: "SRABCDE",
    creditVnd: weekCredit ? 19000 : 0,
    weekCredit,
  };
}

async function open(page: Page, baseURL: string, { theme, width, weekCredit }: { theme: "light" | "dark"; width: number; weekCredit: boolean }) {
  const events: { event: string; detail: string }[] = [];
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
  await page.route("**/api/**", async (route: Route) => {
    const request = route.request();
    const p = new URL(request.url()).pathname;
    if (p === "/api/pro/status")
      return route.fulfill({
        json: { tier: "MEMBER", bypass: false, entitlement: null, request: null, paymentsEnabled: true, autoConfirm: true, plans: plans(weekCredit), order: order(weekCredit), neverPaid: !weekCredit, proof: { members: 1250, gradedThisWeek: 340, passedThisWeek: 12, paidMembers: 64 } },
      });
    // The running offer applies its code by itself; the real API always answers with a list of plans.
    if (p.startsWith("/api/pro/vouchers/")) return route.fulfill({ json: { code: p.split("/").pop(), plans: [] } });
    if (p === "/api/pro/orders") return route.fulfill({ json: request.method() === "GET" ? [] : order(weekCredit) });
    if (p === "/api/funnel/events") {
      events.push(JSON.parse(request.postData() ?? "{}"));
      return route.fulfill({ status: 204, body: "" });
    }
    if (p === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER", features: {} } });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/me/pro/");
  await expect(page.getByText("Thanh toán thế nào")).toBeVisible();
  return events;
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

for (const theme of ["light", "dark"] as const) {
  for (const width of WIDTHS) {
    test(`thanh toán ${width}px ${theme}: số thật, gói 7 ngày, khối thanh toán, câu hỏi thường gặp`, async ({ page, baseURL }) => {
      await open(page, baseURL!, { theme, width, weekCredit: false });
      await expect(page.getByText("1.250 thành viên")).toBeVisible();
      await expect(page.getByText("340 câu trả lời được AI chấm tuần này")).toBeVisible();
      await expect(page.getByText(/bài tập và lab/)).toHaveCount(0);
      await expect(page.getByRole("radio", { name: /Pro 7 ngày/ })).toContainText("Thử trước");
      await expect(page.getByText(/Mua gói dài hơn trong 7 ngày thì .* đã trả được trừ/)).toBeVisible();
      await expect(page.getByText("Pro tự mở sau khoảng 10 giây khi tiền về.")).toBeVisible();
      await expect(page.locator("li", { hasText: "Lỗi thanh toán?" }).getByRole("button", { name: "Báo lỗi" })).toBeVisible();
      await expect(page.getByText("Có tự gia hạn không?")).toBeVisible();
      await noHorizontalScroll(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/checkout-${width}-${theme}.png`, fullPage: true });
    });
  }
}

test("nâng cấp trong 7 ngày: gói và đơn ghi đã trừ 19k", async ({ page, baseURL }) => {
  await open(page, baseURL!, { theme: "light", width: 1440, weekCredit: true });
  await expect(page.getByRole("radio", { name: /Pro 3 tháng/ })).toContainText("Đã trừ 19k từ gói 7 ngày");
  await expect(page.getByText("Đã trừ 19k từ gói 7 ngày").nth(1)).toBeVisible();
  await expect(page.getByRole("radio", { name: /Pro 7 ngày/ })).not.toContainText("Thử trước");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/checkout-week-credit.png`, fullPage: true });
});

test("rời trang sau khi thấy QR: hỏi một chạm, gửi lý do rồi đi tiếp", async ({ page, baseURL }) => {
  const events = await open(page, baseURL!, { theme: "light", width: 1440, weekCredit: false });
  await page.getByRole("link", { name: "Câu hỏi miễn phí" }).click();
  const dialog = page.getByRole("dialog", { name: "Bạn chưa thanh toán vì sao?" });
  await expect(dialog).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/checkout-exit-survey.png` });
  await dialog.getByRole("button", { name: "Chưa tin" }).click();
  await expect(page).toHaveURL(/\/interview\/$/);
  expect(events).toContainEqual({ event: "checkout_exit_reason", detail: "no_trust" });
});

test("/pro: gói 7 ngày Thử trước", async ({ page }) => {
  await page.route("**/api/pro/plans**", (route) => route.fulfill({ json: { paymentsEnabled: true, plans: plans(false) } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/pro/");
  await expect(page.getByText(/Mua gói dài hơn trong 7 ngày thì .* đã trả được trừ/)).toBeVisible();
  await expect(page.getByText("Thử trước", { exact: true })).toBeVisible();
  await noHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/pro-page.png`, fullPage: true });
});

test("thanh toán: giá báo trước nằm dưới giá của gói sắp đổi, gói không đổi thì không có", async ({ page, baseURL }) => {
  const from = "2026-12-31T17:00:00Z";
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL! }]);
  await page.route("**/api/**", (route: Route) => {
    const p = new URL(route.request().url()).pathname;
    const list = [...plans(false).map((plan) => (plan.code === "PRO_3M" ? { ...plan, nextPriceVnd: 149000, nextPriceFrom: from } : plan)), { code: "PRO_LIFE", name: "Pro trọn đời", priceVnd: 299000, months: 36, lifetime: true, tier: "PRO", availableUntil: from }];
    if (p === "/api/pro/status") return route.fulfill({ json: { tier: "MEMBER", bypass: false, entitlement: null, request: null, paymentsEnabled: true, autoConfirm: true, plans: list, order: order(false) } });
    if (p.startsWith("/api/pro/vouchers/")) return route.fulfill({ json: { code: p.split("/").pop(), plans: [] } });
    if (p === "/api/pro/orders") return route.fulfill({ json: route.request().method() === "GET" ? [] : order(false) });
    if (p === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER", features: {} } });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/me/pro/");
  await expect(page.getByRole("radio", { name: /Pro 3 tháng/ })).toContainText("Từ 01/01/2027: 149.000đ");
  await expect(page.getByRole("radio", { name: /Pro trọn đời/ })).toContainText("Ngừng bán từ 01/01/2027");
  await expect(page.getByRole("radio", { name: /Pro 7 ngày/ })).not.toContainText("01/01/2027");
  await noHorizontalScroll(page);
});

const SAVE = { name: "Lưu ảnh QR" };

test.describe("lưu ảnh QR trên iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", hasTouch: true, isMobile: true });

  type Shared = { files: [string, string][]; closes: boolean };
  // Tải xuống trên iPhone thì ảnh vào app Tệp, app ngân hàng không thấy: phải là bảng chia sẻ, có "Lưu hình ảnh" vào Ảnh.
  for (const closes of [false, true])
    test(`mở bảng chia sẻ với ảnh PNG${closes ? ", tự đóng thì không báo lỗi" : ""}`, async ({ page, baseURL }) => {
      await page.addInitScript((isClosing) => {
        const shared: Shared = { files: [], closes: isClosing };
        Object.assign(window, { shared });
        navigator.canShare = () => true;
        navigator.share = async (data) => {
          shared.files.push(...(data?.files ?? []).map((file): [string, string] => [file.name, file.type]));
          if (isClosing) throw new DOMException("closed", "AbortError");
        };
      }, closes);
      const downloads: string[] = [];
      page.on("download", (download) => downloads.push(download.suggestedFilename()));
      await open(page, baseURL!, { theme: "light", width: 390, weekCredit: false });
      await page.getByRole("button", SAVE).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { shared: Shared }).shared.files)).toEqual([["steelreed-SRABCDE.png", "image/png"]]);
      await expect(page.getByText("Chưa lưu được ảnh")).toHaveCount(0);
      expect(downloads).toEqual([]);
      await noHorizontalScroll(page);
    });
});

test.describe("lưu ảnh QR trên Android", () => {
  test.use({ userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36", hasTouch: true, isMobile: true });

  test("tải ảnh về máy; mã trên màn cũng là ảnh, nhấn giữ lưu được", async ({ page, baseURL }) => {
    await open(page, baseURL!, { theme: "dark", width: 390, weekCredit: false });
    await expect(page.locator('img[alt^="Mã VietQR"]')).toHaveAttribute("src", /^data:image\/png;base64,/);
    const download = page.waitForEvent("download");
    await page.getByRole("button", SAVE).click();
    expect((await download).suggestedFilename()).toBe("steelreed-SRABCDE.png");
  });
});
