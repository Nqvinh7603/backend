import { expect, test, type Page, type Route } from "@playwright/test";

// Trang thẻ kết quả /s/<mã>/ với API giả (scripts/mock-session-api.mjs trả thẻ ở server): thẻ Kiểm tra trình độ bản miễn phí
// có lời mời "Bạn yếu nhất phần nào?" về /level-test/?ref=share; chủ nhân thấy nút "Xoá thẻ", người khác không; thẻ đã xoá
// thì trang ghi "Thẻ này đã được chủ nhân xoá" và mời thử AI chấm. Mọi khổ 375/1440/1920, sáng và tối, không cuộn ngang.
// SHOTS=<thư mục> thì chụp ảnh từng khổ.
const FREE = "lvlfree000000001";
const DELETED = "deleted000000001";
const SHOTS = process.env.SHOTS;
const WIDTHS = [375, 1440, 1920];

async function open(page: Page, baseURL: string, id: string, { theme, mine, width }: { theme: "light" | "dark"; mine: boolean; width: number }) {
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
  await page.route("**/api/**", async (route: Route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === `/api/shares/${id}/mine`) return route.fulfill({ json: { mine } });
    if (p === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER", features: {} } });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/s/${id}/`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

for (const theme of ["light", "dark"] as const) {
  for (const width of WIDTHS) {
    test(`thẻ miễn phí ${width}px ${theme}: lời mời yếu nhất + nút xoá cho chủ nhân`, async ({ page, baseURL }) => {
      await open(page, baseURL!, FREE, { theme, mine: true, width });
      const invite = page.getByRole("link", { name: /Bạn yếu nhất phần nào\?/ });
      await expect(invite).toHaveAttribute("href", "/level-test/?ref=share");
      await expect(page.getByRole("button", { name: "Xoá thẻ" })).toBeVisible();
      // Nút xoá hiện sau /mine: phải nằm cùng hàng với "Sao chép link" (không đẩy chân trang xuống).
      const [copyBox, deleteBox] = await Promise.all([page.locator("button", { hasText: "Sao chép link" }).boundingBox(), page.getByRole("button", { name: "Xoá thẻ" }).boundingBox()]);
      expect(Math.abs(copyBox!.y - deleteBox!.y)).toBeLessThan(2);
      await noHorizontalScroll(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/share-free-${width}-${theme}.png`, fullPage: true });
    });

    test(`thẻ đã xoá ${width}px ${theme}`, async ({ page, baseURL }) => {
      await open(page, baseURL!, DELETED, { theme, mine: false, width });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thẻ này đã được chủ nhân xoá");
      await expect(page.getByRole("link", { name: /Thử AI chấm/ })).toHaveAttribute("href", "/interview/ai/?ref=share");
      await noHorizontalScroll(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/share-deleted-${width}-${theme}.png`, fullPage: true });
    });
  }
}

test("người xem không phải chủ nhân: không có nút xoá", async ({ page, baseURL }) => {
  await open(page, baseURL!, FREE, { theme: "light", mine: false, width: 1440 });
  await expect(page.getByRole("link", { name: "Tải ảnh" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Xoá thẻ" })).toHaveCount(0);
});

test("ảnh og của thẻ đã xoá không vẽ kết quả (410)", async ({ request }) => {
  const response = await request.get(`/card/s/${DELETED}`);
  expect(response.status()).toBe(410);
});
