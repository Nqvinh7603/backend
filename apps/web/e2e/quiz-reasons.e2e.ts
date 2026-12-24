import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Làm sai ở đâu cũng phải biết vì sao: Đấu nhanh (lúc lộ đáp án, trang kết quả) và báo cáo Kiểm tra trình độ ghi lý do cho từng
// lựa chọn. Dữ liệu từ scripts/lib/mock-quiz-results.mjs: 5 câu, sai, đúng, sai, hết giờ, đúng.
// SHOTS=<thư mục> thì chụp thêm ảnh từng cỡ, sáng và tối.
const SHOTS = process.env.SHOTS;
const SIZES = [{ width: 390, height: 844 }, { width: 1243, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }];

async function open(page: Page, baseURL: string, url: string) {
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.routeWebSocket(/\/api\/ws\/duel/, () => undefined);
  await page.goto(url);
}

async function shoot(page: Page, name: string) {
  if (!SHOTS) return;
  for (const scheme of ["light", "dark"] as const) {
    await page.evaluate((value) => localStorage.setItem("theme", value), scheme);
    await page.reload();
    await expect(page.locator("main [data-option-reason]").first()).toBeVisible();
    await page.waitForTimeout(1_200);
    await page.screenshot({ path: path.join(SHOTS, `${name}-${scheme}.png`), fullPage: true });
  }
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const size of SIZES) {
  test.describe(`${size.width}`, () => {
    test.use({ viewport: size, deviceScaleFactor: size.width === 1243 ? 1.8 : 1 });

    test("Given a finished duel, Then questions I missed are open with a reason on every option", async ({ page, baseURL }) => {
      await open(page, baseURL!, "/dau/duefnd/");
      const rounds = page.locator("main details");
      await expect(rounds).toHaveCount(5);
      await expect(page.locator("main details[open]")).toHaveCount(3);
      await expect(rounds.nth(0).locator("[data-option-reason]")).toHaveCount(4);
      await expect(rounds.nth(0).getByText("Bạn chọn")).toBeVisible();
      await expect(rounds.nth(3).getByText("Hết giờ")).toBeVisible();
      await rounds.nth(1).locator("summary").click();
      await expect(rounds.nth(1).locator("[data-option-reason]").first()).toBeVisible();
      expect(await sideways(page)).toBe(0);
      await shoot(page, `duel-result-${size.width}`);
    });

    test("Given my wrong pick is revealed, Then it says why right under it", async ({ page, baseURL }) => {
      await open(page, baseURL!, "/dau/duerev/");
      await expect(page.locator("main [data-option-reason]")).toHaveCount(1);
      await expect(page.locator("main [data-option-reason]")).toBeVisible();
      expect(await sideways(page)).toBe(0);
      await shoot(page, `duel-reveal-${size.width}`);
    });

    test("Given a full level test report, Then every missed question explains all four options", async ({ page, baseURL }) => {
      await open(page, baseURL!, "/level-test/result/?id=reporta1");
      const missed = page.getByRole("region", { name: "Câu làm sai, kèm giải thích" });
      await expect(missed.locator("[data-option-reason]")).toHaveCount(12);
      await expect(missed.getByText("Đáp án đúng")).toHaveCount(3);
      expect(await sideways(page)).toBe(0);
      await shoot(page, `level-report-${size.width}`);
    });
  });
}
