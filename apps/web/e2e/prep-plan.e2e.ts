import { expect, test, type Page } from "@playwright/test";

// Lộ trình ôn (/me/plan): có lộ trình và chưa có, API chậm 400 ms. Số ngày lấy thẳng từ câu trả lời, không phụ thuộc hôm nay là ngày nào.
const WIDTHS = [[390, 844], [1243, 800], [1440, 900], [1920, 1080]] as const;
const iso = (offset: number) => new Date(Date.now() + 7 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TITLE = "Index là gì, khi nào nó làm truy vấn chậm đi?";

function samplePlan() {
  let id = 0;
  const days = Array.from({ length: 5 }, (_, index) => ({
    day: index + 1,
    date: iso(index - 1),
    items: Array.from({ length: 3 }, () => ({ id: ++id, kind: "question", topic: "sql-queries", slug: "sql-index-basics", titleVi: TITLE, titleEn: TITLE, level: "junior", access: "free", locked: false, done: index === 0 })),
  }));
  return { interviewDate: iso(4), startDate: iso(-1), days: 5, today: 2, level: "junior", focusTopics: [], weakTopics: [], pro: true, total: 15, done: 3, plan: days };
}

async function open(page: Page, baseURL: string, hasPlan: boolean) {
  const ticks: string[] = [];
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.addInitScript(() => {
    localStorage.setItem("sr-banner-audience", "FREE");
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.route("**/api/me/plan**", async (route) => {
    if (route.request().method() !== "GET") {
      ticks.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
      return route.fulfill({ status: 204 });
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
    return hasPlan ? route.fulfill({ json: samplePlan() }) : route.fulfill({ status: 404, json: { code: "not_found" } });
  });
  await page.goto("/me/plan/");
  return ticks;
}

for (const [width, height] of WIDTHS) {
  for (const hasPlan of [true, false]) {
    test(`Lộ trình ôn, ${hasPlan ? "có" : "chưa có"} lộ trình, ${width}px: không xê dịch, không tràn ngang`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height });
      await open(page, baseURL!, hasPlan);
      await expect(page.getByRole("heading", { name: hasPlan ? "Cả lộ trình" : "Lập lộ trình", exact: true })).toBeVisible();
      await page.waitForTimeout(1_000);
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    });
  }
}

test("Lộ trình ôn: đánh dấu một mục hôm nay thì gửi lên máy chủ, ngày sau gập lại được", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const ticks = await open(page, baseURL!, true);
  const today = page.getByRole("region", { name: "Hôm nay" });
  await today.getByRole("checkbox").first().click();
  await expect(today.getByRole("checkbox").first()).toBeChecked();
  await expect.poll(() => ticks).toEqual(["PUT /api/me/plan/items/4"]);

  const lastDay = page.locator("details").last();
  await expect(lastDay).not.toHaveAttribute("open", "");
  await lastDay.locator("summary").click();
  await expect(lastDay.getByText(TITLE).first()).toBeVisible();
});
