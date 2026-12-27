import { expect, test } from "@playwright/test";

// Luyện tập: chọn một loại thì thấy đúng khung của nó và một nút chính, ở màn rộng lẫn điện thoại.
for (const width of [390, 1440]) {
  test(`chọn loại bài thì khung đổi theo, ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/practice/");
    const review = page.getByRole("button", { name: /Review PR/ });
    await expect(page.getByRole("button", { name: /^1.*Java|Java.*bài/ })).toHaveAttribute("aria-expanded", "true");
    await review.click();
    await expect(review).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator('[id^="hub-"]:visible')).toHaveCount(1);
    await expect(page.locator("#hub-review").getByRole("link", { name: "Mở bài mẫu" })).toHaveAttribute("href", /\/practice\/sample\/review-pr/);
    await expect(review).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}
