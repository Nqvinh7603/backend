import { expect, test, type Page } from "@playwright/test";

// Trang chủ thành viên: chồng thẻ chấm ngay tại chỗ, hệ thống dựng từ tiến độ thật.
const DAY = 86_400_000;
type Row = { href: string; pro?: true };

async function open(page: Page, baseURL: string, dueCount: number) {
  const rows = (await (await page.request.get("/search/questions/")).json()) as Row[];
  const ids = rows.filter((row) => !row.pro).slice(0, dueCount).map((row) => `kb-${row.href.split("/").filter(Boolean).at(-1)}`);
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.addInitScript(
    ({ ids, DAY }) => {
      if (localStorage.getItem("vinhnq-progress")) return;
      const cards = Object.fromEntries(ids.map((id, index) => [id, { box: 1, due: Date.now() - DAY - index, at: Date.now() - 3 * DAY }]));
      localStorage.setItem("vinhnq-progress", JSON.stringify({ version: 1, nodes: {}, reading: {}, cards }));
    },
    { ids, DAY },
  );
  await page.route("**/api/welcome", (route) => route.fulfill({ json: { level: "junior", goal: "two_weeks" } }));
  await page.goto("/");
  await expect(page.locator(".mh-stage")).toHaveAttribute("aria-busy", "false");
  return ids;
}

test("Có câu đến hạn: Space lật ra 3 ý, phím 2 chấm Nhớ, số giảm và lịch được ghi", async ({ page, baseURL }) => {
  await open(page, baseURL!, 3);
  const count = page.locator(".mh-big-number");
  const top = page.locator('.mh-card[data-pos="0"]');
  await expect(count).toHaveText("3");
  await page.keyboard.press("Space");
  await expect(top.locator(".mh-points li")).toHaveCount(3);
  await expect(top.getByRole("button", { name: "Chưa nhớ" })).toBeFocused();
  await page.keyboard.press("2");
  await expect(count).toHaveText("2");
  await expect(top.getByRole("button", { name: "Lật thẻ" })).toBeFocused();
  await top.getByRole("button", { name: "Lật thẻ" }).click();
  await top.getByRole("button", { name: "Chưa nhớ" }).click();
  await expect(count).toHaveText("1");
  const boxes = await page.evaluate(() => Object.values((JSON.parse(localStorage.getItem("vinhnq-progress")!) as { cards: Record<string, { box: number }> }).cards).map((card) => card.box));
  expect(boxes.sort()).toEqual([1, 1, 2]);
});

test("Hệ thống: phần đã học khác phần chưa học, bàn phím thấy câu tiếp theo", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, baseURL!, 3);
  await expect(page.locator(".mh-part")).toHaveCount(8);
  const started = page.locator(".mh-part[data-started]").first();
  await started.locator(".mh-part-link").focus();
  await expect(started.locator(".mh-next")).toHaveCSS("opacity", "1");
  await expect(started.locator(".mh-next")).toHaveAttribute("href", /\/interview\/.+\/.+\//);
});

test("Người mới: chưa học chủ đề nào, thẻ trên cùng có nút Lật thẻ; không tràn ngang ở 390", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, baseURL!, 0);
  await expect(page.locator(".mh-part[data-started]")).toHaveCount(0);
  await expect(page.locator('.mh-card[data-pos="0"]').getByRole("button", { name: "Lật thẻ" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
