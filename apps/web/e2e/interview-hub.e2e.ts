import { expect, test } from "@playwright/test";

test("Phỏng vấn: trả lời ngay một câu, biết đúng sai, sang câu nhóm khác; ô tìm lọc được ô chủ đề", async ({ page }) => {
  await page.goto("/interview/");
  const card = page.getByRole("region", { name: "Trả lời thử một câu" });
  const options = card.getByRole("group", { name: "Các lựa chọn" }).getByRole("button");
  await expect(options).toHaveCount(4);
  const question = await card.getByRole("heading").innerText();
  const height = (await card.boundingBox())!.height;
  await options.first().click();
  await expect(card.getByText(/^(Chính xác|Chưa đúng)$/)).toBeVisible();
  // Chọn là khoá: đúng một đáp án đúng, bấm ô khác không đổi gì.
  await expect(card.locator('[data-state="right"].try-option')).toHaveCount(1);
  await options.nth(2).click({ force: true });
  await expect(options.first()).toHaveAttribute("aria-pressed", "true");
  expect(Math.abs((await card.boundingBox())!.height - height)).toBeLessThan(80);
  await card.getByRole("button", { name: "Câu tiếp" }).click();
  await expect(card.getByRole("heading")).not.toHaveText(question);
  await expect(card.getByRole("heading")).toBeFocused();

  await page.getByRole("searchbox", { name: "Tìm chủ đề hoặc câu hỏi…" }).fill("kafka");
  await expect(page.locator(".hub-tile")).toHaveCount(1);
});

test("Phỏng vấn trên điện thoại: ô tìm và ô chủ đề đầu tiên nằm trong màn đầu, không cuộn ngang", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/interview/");
  await expect(page.getByRole("searchbox", { name: "Tìm chủ đề hoặc câu hỏi…" })).toBeInViewport();
  await expect(page.locator(".hub-tile").first()).toBeInViewport({ ratio: 0.5 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});
