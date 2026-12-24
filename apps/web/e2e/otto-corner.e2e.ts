import { expect, test, type Page } from "@playwright/test";

// Góc phải dưới chỉ có Otto đứng sẵn (24/12/2026: nút báo lỗi đứng sẵn thì đè lên giá sổ tay và tên bài ở mép phải).
const BUG = { name: "Báo lỗi", exact: true };

async function openAsGuest(page: Page) {
  await page.route("**/api/**", (route) => route.fulfill(new URL(route.request().url()).pathname === "/api/me" ? { status: 401, json: {} } : { json: {} }));
  await page.goto("/interview/");
  await expect(page.locator(".otto-button")).toBeVisible();
}

test("Given a mouse, When Otto is hovered, Then the bug button appears, stays while the pointer crosses the gap, and opens the form", async ({ page }) => {
  await openAsGuest(page);
  const otto = page.locator(".otto-button");
  await expect(page.getByRole("button", BUG)).toHaveCount(0);

  const box = (await otto.boundingBox())!;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height / 2);
  await expect(page.getByRole("button", BUG)).toBeVisible();
  await page.mouse.move(x, box.y - 4, { steps: 6 });
  await page.waitForTimeout(250);
  await page.mouse.move(x, box.y - 24, { steps: 6 });
  await page.getByRole("button", BUG).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("Given a keyboard, When Otto is focused, Then Tab reaches the bug button", async ({ page }) => {
  await openAsGuest(page);
  // Tới Otto bằng phím (lùi một bước rồi tiến lại) để trình duyệt coi là focus bàn phím.
  await page.locator(".otto-button").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(page.locator(".otto-button")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", BUG)).toBeFocused();
});

test.describe("màn cảm ứng", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("chỉ có Otto, không có nút báo lỗi nổi", async ({ page }) => {
    await openAsGuest(page);
    await expect(page.locator(".companion-bug")).toBeHidden();
  });
});
