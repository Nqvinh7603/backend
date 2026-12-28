import { expect, test } from "@playwright/test";

// Thư viện: chọn chặng thì lọc danh sách tại chỗ và ghi vào URL, bấm lại thì bỏ lọc.
for (const width of [390, 1440]) {
  test(`thư viện ${width}px: lọc theo chặng, tìm, bỏ lọc`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/posts/");
    const rows = page.locator(".pr-list .pr-row");
    // Lúc mới tải, khung tĩnh (Suspense) và bản thật có thể cùng nằm trong DOM một nhịp.
    await expect(rows).toHaveCount(24);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

    const stage = page.getByRole("navigation", { name: "Chặng lộ trình" }).getByRole("link", { name: /Spring Boot/ });
    await stage.click();
    await expect(page).toHaveURL(/\?stage=spring$/);
    await expect(stage).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("heading", { level: 2, name: "Spring Boot" })).toBeInViewport();
    await stage.click();
    await expect(page).toHaveURL(/\/posts\/$/);

    await page.getByRole("searchbox", { name: "Tìm trong tiêu đề, mô tả và tag" }).fill("zzzzkhongco");
    await expect(page.getByRole("heading", { name: "Không có bài nào khớp" })).toBeVisible();
    await page.getByRole("button", { name: "Xoá bộ lọc" }).click();
    await expect(rows).toHaveCount(24);
  });
}
