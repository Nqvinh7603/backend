import { expect, test, type Page } from "@playwright/test";

// Khối "gói này mở gì cho bạn" trên mã QR (27/12/2026) với API giả: khách mở một câu Pro, đăng nhập, tới trang thanh toán thì thấy đúng
// câu đó. Người đang có Pro không thấy khối này. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const PRO_QUESTION = "/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/";
const MAX_QUESTION = "/interview/microservices/saga-isolation-semantic-lock-tcc/";
const plans = [
  { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7, tier: "PRO" },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3, tier: "PRO" },
  { code: "MAX_1M", name: "Pro Max 1 tháng", priceVnd: 99_000, months: 1, tier: "MAX" },
];

const orderOf = (code: string) => {
  const plan = plans.find((item) => item.code === code)!;
  return { code: "SRABCDE", plan: code, planName: plan.name, tier: plan.tier, amountVnd: plan.priceVnd, regularPriceVnd: plan.priceVnd, promo: false, months: plan.months, days: plan.days ?? 0, status: "PENDING", createdAt: "2026-12-13T08:00:00Z", expiresAt: "2099-01-01T00:00:00Z", qrPayload: "00020101021238570010A000000727012700069704220113VQRQAABBCCDD0208QRIBFTTA53037045405900005802VN62110807SRABCDE6304ABCD", accountName: "STEELREED", memo: "SRABCDE" };
};

async function mock(page: Page, { signedIn = true, hasPro = false }: { signedIn?: boolean; hasPro?: boolean } = {}) {
  let order: ReturnType<typeof orderOf> | null = null;
  await page.unrouteAll();
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/me") return signedIn ? route.fulfill({ json: { id: 9, email: "member@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: hasPro ? "PRO" : "MEMBER", features: {} } }) : route.fulfill({ status: 401, json: {} });
    if (path === "/api/pro/status") return route.fulfill({ json: { tier: hasPro ? "PRO" : "MEMBER", bypass: false, entitlement: hasPro ? { source: "GIFT", expiresAt: "2099-01-01T00:00:00Z" } : null, request: null, paymentsEnabled: true, autoConfirm: true, plans, order } });
    if (path.startsWith("/api/pro/vouchers/")) return route.fulfill({ json: { code: path.split("/").pop(), plans: [] } });
    if (path === "/api/pro/orders" && request.method() === "POST") {
      order = orderOf((JSON.parse(request.postData() ?? "{}") as { plan: string }).plan);
      return route.fulfill({ json: order });
    }
    if (path === "/api/pro/orders") return route.fulfill({ json: [] });
    return route.fulfill({ json: {} });
  });
}

async function openLocked(page: Page, path: string) {
  await mock(page, { signedIn: false });
  await page.goto(path);
  const title = (await page.getByRole("heading", { level: 1 }).innerText()).trim();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("sr_last_lock"))).toContain(title.slice(0, 20));
  return title;
}

const signIn = (page: Page, baseURL: string) => page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
// Link mua đi qua giỏ hàng: đồng ý rồi đặt mới tới mã QR.
async function buy(page: Page, plan: string) {
  await page.goto(`/me/pro/?plan=${plan}`);
  await page.getByRole("checkbox", { name: /đồng ý/ }).click();
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();
}
const note = (page: Page) => page.locator("[data-unlock-note]");

for (const width of [390, 1243, 1440, 1920]) {
  for (const theme of ["light", "dark"] as const) {
    test(`${width}px ${theme}: câu vừa bị khoá hiện ngay trên mã QR`, async ({ page, baseURL }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.setViewportSize({ width, height: 900 });
      const title = await openLocked(page, PRO_QUESTION);
      await signIn(page, baseURL!);
      await mock(page);
      await buy(page, "PRO_3M");
      await expect(page.getByRole("img", { name: /QR/ }).first()).toBeVisible();
      await expect(note(page)).toContainText(`Mở ngay “${title}” bạn vừa xem`);
      await expect(note(page)).toContainText(/Thêm \d+ câu về Spring/);
      await expect(note(page)).toContainText(/Tổng cộng mở thêm [\d.]+ câu phỏng vấn và \d+ bài tập code, SQL/);
      const [noteBox, qrBox] = [await note(page).boundingBox(), await page.getByRole("img", { name: /QR/ }).first().boundingBox()];
      expect(noteBox!.y + noteBox!.height).toBeLessThanOrEqual(qrBox!.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      // Các gói vẫn hiện đủ.
      await expect(page.getByRole("radio", { name: /Pro 7 ngày|Pro 3 tháng/ })).toHaveCount(2);
      if (SHOTS) {
        await page.locator("#pro-pay").evaluate((element) => element.scrollIntoView({ block: "start" }));
        await page.screenshot({ path: `${SHOTS}/unlock-${width}-${theme}.png` });
      }
    });
  }
}

test("câu Pro Max: gói Pro nói chưa mở, chuyển sang Max thì mở", async ({ page, baseURL }) => {
  const title = await openLocked(page, MAX_QUESTION);
  await signIn(page, baseURL!);
  await mock(page);
  await buy(page, "PRO_3M");
  await expect(note(page)).toContainText(`“${title}” chỉ có ở Pro Max, gói này chưa mở được`);
  await page.getByRole("tab", { name: /Max/ }).click();
  await expect(note(page)).toContainText(`Mở ngay “${title}” bạn vừa xem`);
});

test("vào thẳng trang thanh toán: chỉ dòng tổng; đang có Pro: không có khối này", async ({ page, baseURL }) => {
  await signIn(page, baseURL!);
  await mock(page);
  await page.goto("/en/me/pro/");
  await expect(note(page).getByRole("listitem")).toHaveCount(1);
  await expect(note(page)).toContainText("more interview questions");
  await mock(page, { hasPro: true });
  await page.goto("/me/pro/");
  await expect(page.locator("#pro-plans")).toBeVisible();
  await expect(note(page)).toHaveCount(0);
});
