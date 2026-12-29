import { expect, test } from "@playwright/test";

// Lộ trình: khung rộng thì chặng ở cột trái, bài của chặng đang chọn ở cột phải; khung hẹp thì bấm chặng để mở và đóng.
const watchShift = () => {
  const state = window as unknown as { __cls: number };
  state.__cls = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) state.__cls += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
};

for (const width of [1243, 1440, 1920]) {
  test(`Given ${width}px, When a stage is chosen, Then its lessons replace the ones on the right`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(watchShift);
    await page.goto("/roadmap/");
    const first = page.locator("#java-co-ban-lessons");
    const git = page.locator("#git-lessons");
    await expect(first).toBeVisible();
    await expect(git).toBeHidden();
    const button = page.getByRole("button", { name: /4\. Git và GitHub/ });
    await expect(page.getByRole("button", { name: /1\. Java cơ bản/ })).toHaveAttribute("aria-expanded", "true");
    await button.click();
    await expect(git).toBeVisible();
    await expect(first).toBeHidden();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    const [left, right] = [await button.boundingBox(), await git.boundingBox()];
    expect(right!.x).toBeGreaterThan(left!.x + left!.width);
    await button.click();
    await expect(git).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}

test("Given 390px, When a stage is tapped twice, Then its lessons open and close below it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/roadmap/");
  const git = page.locator("#git-lessons");
  const button = page.getByRole("button", { name: /4\. Git và GitHub/ });
  await expect(page.locator("#java-co-ban-lessons")).toBeHidden();
  await button.click();
  await expect(git).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await button.click();
  await expect(git).toBeHidden();
});

test("Given a link to #git, Then that stage is the one shown", async ({ page }) => {
  await page.setViewportSize({ width: 1243, height: 900 });
  await page.goto("/roadmap/#git");
  await expect(page.locator("#git-lessons")).toBeVisible();
  await expect(page.locator("#git")).toBeInViewport();
});
