import { expect, test } from "@playwright/test";

// Luyện tập: bốn nhóm, tám loại bài đều thấy ngay, một nút chính; khách bấm loại sau cổng thì tới bài mẫu, không tới trang đăng nhập.
for (const width of [390, 1440]) {
  test(`bốn nhóm bài, khách mở được bài mẫu, ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/practice/");
    await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["Viết code", "Đọc và sửa code", "Dự án và hạ tầng", "Mô phỏng"]);
    await expect(page.locator(".kind")).toHaveCount(8);
    await expect(page.locator(".ps-action:visible")).toHaveCount(1);
    await expect(page.locator(".ps-action:visible")).toBeInViewport();
    const review = page.locator("#hub-review");
    await expect(review.getByRole("link", { name: "Review PR", exact: true })).toHaveAttribute("href", /\/practice\/sample\/review-pr/);
    await expect(review.getByRole("link", { name: "Xem bài mẫu: Review PR" })).toHaveAttribute("href", /\/practice\/sample\/review-pr/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}
