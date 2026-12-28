import { expect, test } from "@playwright/test";

// Bước làm quen: người chưa biết code chọn "Mới bắt đầu", không phải chọn mục tiêu phỏng vấn, và vào thẳng bài đầu tiên.
test("Mới bắt đầu: một lần chọn, lưu mức API hiểu, tới bài đầu của lộ trình", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  const saved: unknown[] = [];
  await page.route("**/api/welcome", (route) => {
    if (route.request().method() === "POST") saved.push(route.request().postDataJSON());
    return route.fulfill({ json: { level: null, goal: null } });
  });
  await page.route("**/api/welcome/*", (route) => route.fulfill({ json: { level: null, goal: null } }));
  await page.goto("/welcome/");
  const start = page.getByRole("button", { name: "Học bài đầu tiên" });
  await expect(start).toHaveCount(0);
  await expect(async () => {
    await page.getByRole("radio", { name: /^Mới bắt đầu/ }).click();
    await expect(start).toBeEnabled({ timeout: 1_000 });
  }).toPass();
  await expect(page.getByRole("radiogroup", { name: "Mục tiêu" })).toBeHidden();
  await start.click();
  await page.waitForURL("**/learn/chuong-trinh-dau-tien/");
  expect(saved).toEqual([{ level: "junior", goal: "learning" }]);
});
