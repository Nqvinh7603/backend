import { expect, test } from "@playwright/test";

// Noel (đồng hồ của trang đặt cố định 24/12/2026): ông già Noel nằm trong khoảng trống của thanh đầu trang, không chạm nút nào, không làm
// trang tràn ngang; tuyết ở sau nội dung.
const WIDTHS = [[360, 760], [390, 844], [768, 1024], [1024, 768], [1243, 800], [1440, 900], [1920, 1080]] as const;

for (const [width, height] of WIDTHS) {
  test(`${width}px: không gì của Noel đè lên nội dung`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date("2026-12-24T03:00:00Z"));
    await page.route("**/api/**", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 401, json: { error: "unauthenticated" } }) : route.fulfill({ status: 204, body: "" })));
    await page.goto("/interview/");
    await expect(page.locator(".season-fall")).toBeAttached();
    await page.waitForTimeout(2200);
    const seen = await page.evaluate(() => {
      const tow = document.querySelector<HTMLElement>(".season-tow")!;
      const box = tow.getBoundingClientRect();
      const others = [...document.querySelectorAll<HTMLElement>("header a, header button")].filter((element) => element !== tow && element.offsetWidth > 0);
      return {
        isShown: tow.offsetWidth > 0,
        touched: tow.offsetWidth === 0 ? 0 : others.filter((element) => element.getBoundingClientRect().left < box.right - 0.5 && element.getBoundingClientRect().right > box.left + 0.5).length,
        cut: tow.offsetWidth === 0 ? 0 : tow.scrollWidth - tow.clientWidth,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        layer: Number(getComputedStyle(document.querySelector(".season-fall")!).zIndex),
      };
    });
    expect(seen).toMatchObject({ touched: 0, cut: 0, overflow: 0 });
    expect(seen.layer).toBeLessThan(0);
    if (width >= 1024) expect(seen.isShown).toBe(true);
  });
}
