import { expect, test } from "@playwright/test";

// Bản đồ hệ thống: bấm tình huống thì bản đồ, lời giải và câu hỏi đổi theo; ở điện thoại 3 ý đứng trước hình.
test("khách: sân khấu tự chạy tới sự cố, chạm vào thì thôi tự chạy, tắt khối nào câu hỏi đổi theo khối đó", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const stage = page.locator(".stage");
  await stage.scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Redis chết" })).toHaveAttribute("aria-pressed", "true", { timeout: 10_000 });
  await stage.getByRole("button", { name: "Bật lại Redis" }).click();
  await stage.getByRole("button", { name: "Tắt Worker" }).click();
  await expect(page.getByRole("button", { name: "Worker dừng" })).toHaveAttribute("aria-pressed", "true");
  await expect(stage.locator('[data-live="backlog"]')).not.toHaveText("0");
  // Đã chạm: đợi lâu hơn một nhịp tự chạy mà trạng thái không đổi.
  await page.waitForTimeout(4_000);
  await expect(page.getByRole("button", { name: "Worker dừng" })).toHaveAttribute("aria-pressed", "true");
  const question = page.getByRole("link", { name: /Đọc câu này/ });
  await expect(question).toHaveCount(1);
  await expect(question).toHaveAttribute("href", /why-message-broker/);
  await question.click();
  await expect(page.getByRole("heading", { level: 1, name: /Message broker/ })).toBeVisible();
});

test("khách trên điện thoại: khối bấm được bằng ngón tay, nút học bài đầu nằm trong màn đầu, không cuộn ngang", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Học bài đầu tiên" }).first()).toBeInViewport();
  await expect(page.getByRole("link", { name: "Thử 8 câu trắc nghiệm" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Tắt Order API 1" }).click();
  await expect(page.getByRole("button", { name: "Mất một máy API" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-plan="tall"] [data-live="api2"]')).toHaveText(/^(9|10)\.\d{3}\/giây$/, { timeout: 8_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("giảm chuyển động: bản đứng yên đủ hình đủ số, bấm vẫn đổi", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator('.stage [data-live="errors"]')).toHaveText("50%");
  await expect(page.locator(".stage[data-live-canvas]")).toHaveCount(0);
  await page.locator(".stage").getByRole("button", { name: "Bật lại Redis" }).click();
  await expect(page.locator('.stage [data-live="errors"]')).toHaveText("0%");
});

test("trang câu hỏi: mỗi ý chạy một tình huống, chọn bằng bàn phím được", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/interview/messaging-kafka/why-message-broker/");
  const points = page.locator("button[aria-pressed]").filter({ has: page.locator(".key-point") });
  await expect(points).toHaveCount(3);
  const map = page.locator(".sysmap").first();
  const [pointBox, mapBox] = [await points.last().boundingBox(), await map.boundingBox()];
  expect(pointBox!.y).toBeLessThan(mapBox!.y);
  await points.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(points.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(points.nth(0)).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});
