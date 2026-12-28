import { expect, test } from "@playwright/test";

// Thư viện: ô chặng lọc lưới tại chỗ và ghi vào URL, bấm lại thì bỏ lọc; bài lớn đầu trang không lặp lại trong lưới.
for (const width of [390, 1440]) {
  test(`thư viện ${width}px: lọc theo ô chặng, tìm, bỏ lọc`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/posts/");
    const lead = page.locator(".pt-lead");
    const cards = page.locator(".lb-grid .pt");
    // Lúc mới tải, khung tĩnh (Suspense) và bản thật có thể cùng nằm trong DOM một nhịp.
    await expect(lead).toHaveCount(1);
    const leadHref = (await lead.getAttribute("href"))!;
    await expect(cards).toHaveCount(23);
    await expect(page.locator(`.lb-grid a[href="${leadHref}"]`)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

    const tile = page.getByRole("navigation", { name: "Chặng lộ trình" }).getByRole("link", { name: /Spring Boot/ });
    await tile.click();
    await expect(page).toHaveURL(/\?stage=spring$/);
    await expect(tile).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("heading", { level: 2, name: "Spring Boot" })).toBeInViewport();
    await expect(page.locator('.lb-grid .pt:not([data-nb-book="spring"])')).toHaveCount(0);
    await tile.click();
    await expect(page).toHaveURL(/\/posts\/$/);

    await page.getByRole("searchbox", { name: "Tìm trong tiêu đề, mô tả và tag" }).fill("zzzzkhongco");
    await expect(page.getByRole("heading", { name: "Không có bài nào khớp" })).toBeVisible();
    await page.getByRole("button", { name: "Xoá bộ lọc" }).click();
    await expect(cards).toHaveCount(23);
  });
}
