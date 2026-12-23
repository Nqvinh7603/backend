import { expect, test, type Page } from "@playwright/test";

// Khoảnh khắc thưởng ở tab Trắc nghiệm: câu đầu trong ngày thêm một ngày vào chuỗi, thẻ thứ ba xong mục tiêu ngày.
function dayKey(ago: number) {
  const date = new Date(Date.now() - ago * 86_400_000);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

// days: số thẻ theo số ngày trước hôm nay.
const storeOf = (days: Record<number, number>) => ({ version: 1, nodes: {}, reading: {}, days: Object.fromEntries(Object.entries(days).map(([ago, cards]) => [dayKey(Number(ago)), { cards, topics: 0, code: 0 }])) });

async function open(page: Page, baseURL: string, server: Record<number, number> | null, isMember = true) {
  if (isMember) await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  const data = server && storeOf(server);
  await page.route("**/api/progress", (route) => route.fulfill({ json: { version: 2, data } }));
  const synced = isMember ? page.waitForResponse("**/api/progress") : null;
  await page.goto("/interview/quiz/");
  await synced;
  await expect(page.getByRole("group", { name: "Các lựa chọn" })).toBeVisible();
}

const answer = (page: Page) => page.getByRole("group", { name: "Các lựa chọn" }).getByRole("button").first().click();
const next = (page: Page) => page.getByRole("button", { name: "Câu tiếp" }).click();
const card = (page: Page) => page.locator(".reward");

test("Thành viên học ba ngày liền: câu đầu hôm nay thành bốn ngày, câu thứ ba xong mục tiêu", async ({ page, baseURL }) => {
  await open(page, baseURL!, { 1: 2, 2: 1, 3: 4 });
  await answer(page);
  await expect(card(page)).toContainText("ngày liên tiếp");
  await expect(page.locator(".reward-new")).toHaveText("4");
  await next(page);
  await answer(page);
  await next(page);
  await answer(page);
  await expect(card(page)).toContainText("Xong mục tiêu hôm nay");
  await expect(card(page)).toHaveCount(0, { timeout: 8000 });
});

test("Đã học hôm nay ở máy khác: số liệu gộp về và câu tiếp theo không ra thưởng chuỗi", async ({ page, baseURL }) => {
  await open(page, baseURL!, { 0: 5, 1: 2 });
  await answer(page);
  await page.waitForTimeout(900);
  await expect(card(page)).toHaveCount(0);
});

test("Khách: không có thẻ thưởng che lời mời đăng ký", async ({ page, baseURL }) => {
  await open(page, baseURL!, null, false);
  await answer(page);
  await page.waitForTimeout(900);
  await expect(card(page)).toHaveCount(0);
});
