import { expect, test } from "@playwright/test";

// Bản đồ hệ thống: bấm tình huống thì bản đồ, lời giải và câu hỏi đổi theo; ở điện thoại 3 ý đứng trước hình.
test("khách: bấm sự cố ở trang đầu thì câu hỏi đổi theo và mở được", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const worker = page.getByRole("button", { name: "Worker dừng" });
  await expect(page.getByRole("button", { name: "Redis chết" })).toHaveAttribute("aria-pressed", "true");
  await worker.click();
  await expect(worker).toHaveAttribute("aria-pressed", "true");
  const question = page.getByRole("link", { name: "Đọc câu này" });
  await expect(question).toHaveCount(1);
  await expect(question).toHaveAttribute("href", /why-message-broker/);
  await question.click();
  await expect(page.getByRole("heading", { level: 1, name: /Message broker/ })).toBeVisible();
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
