import { expect, test } from "@playwright/test";

// Dấu "đang chọn" ở menu trái phải dài đúng bằng mục nó đánh dấu, kể cả ở màn có tỉ lệ điểm ảnh lẻ (1.6, 1.8, thu phóng
// trình duyệt): bản cũ giãn từ 1px nên bị làm tròn lên 2 điểm ảnh, đè xuống mục dưới (23/12/2026).
for (const dpr of [1, 1.6, 1.8]) {
  test(`dấu đang chọn ở menu khớp mục, dpr ${dpr}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 }, deviceScaleFactor: dpr });
    const page = await context.newPage();
    await page.goto("/interview/");
    await expect(page.locator("aside .slide-indicator[data-ready]").first()).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const mark = document.querySelector("aside .slide-indicator[data-ready]")!.getBoundingClientRect();
          const item = document.querySelector('aside [aria-current="page"]')!.getBoundingClientRect();
          return Math.max(Math.abs(mark.height - item.height), Math.abs(mark.top - item.top));
        }),
      )
      .toBeLessThan(1);
    await context.close();
  });
}
