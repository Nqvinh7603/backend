import { expect, test, type Page } from "@playwright/test";

// Đã lưu, Bảng của tôi, Dự án của tôi: có dữ liệu và chưa có gì, API chậm 400 ms.
const WIDTHS = [[390, 844], [1243, 800], [1440, 900], [1920, 1080]] as const;
const AT = Date.parse("2026-12-01T09:00:00+07:00");
const board = { id: 1, title: "Ôn phỏng vấn", color: "blue", starred: false, archived: false, lastOpenedAt: "2026-12-01T09:00:00Z", createdAt: "2026-12-01T09:00:00Z", cardCount: 9, doneCount: 2, nextDue: null, overdueCount: 0 };
const project = { id: 1, title: "MiniWallet", stack: ["spring-boot", "redis"], storyFilled: 6, answeredOk: 5, answeredNo: 0, pitchWords: 210, version: 1, createdAt: "2026-12-01T09:00:00Z", updatedAt: "2026-12-01T09:00:00Z", readOnly: false };
const SAVED = { "post:cache-aside-va-invalidation": { at: AT }, "question:kb-design-url-shortener": { at: AT - 1000 } };

async function open(page: Page, baseURL: string, path: string, hasData: boolean) {
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.addInitScript((saved) => {
    localStorage.setItem("sr-banner-audience", "FREE");
    if (saved && !localStorage.getItem("vinhnq-progress")) localStorage.setItem("vinhnq-progress", JSON.stringify({ version: 1, nodes: {}, reading: {}, cards: {}, days: {}, saved }));
    const state = window as unknown as { __cls: number };
    state.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) state.__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  }, hasData ? SAVED : null);
  const answer = (glob: string, json: unknown) =>
    page.route(glob, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.fulfill({ json });
    });
  await answer("**/api/progress", { data: null, version: 0 });
  await answer("**/api/me/boards", hasData ? [board] : []);
  await answer("**/api/me/boards/due*", hasData ? [{ cardId: 7, boardId: 1, boardTitle: board.title, boardColor: "blue", title: "Ôn khoá trong transaction", dueDate: "2026-12-01" }] : []);
  await answer("**/api/me/projects", { items: hasData ? [project] : [], limit: 1, pro: false });
  await page.goto(path);
}

const PAGES = [
  { path: "/me/saved/", ready: (page: Page) => page.getByRole("link", { name: /Cache-aside/ }), empty: (page: Page) => page.getByRole("link", { name: "Xem bài viết" }) },
  { path: "/me/boards/", ready: (page: Page) => page.getByText("thẻ còn lại trên 1 bảng"), empty: (page: Page) => page.getByText("Chưa có bảng nào", { exact: false }) },
  { path: "/me/projects/", ready: (page: Page) => page.getByText("câu đã trả lời được"), empty: (page: Page) => page.getByRole("link", { name: "Thêm dự án đầu tiên" }) },
];

for (const [width, height] of WIDTHS) {
  for (const { path, ready, empty } of PAGES) {
    for (const hasData of [true, false]) {
      test(`${path} ${hasData ? "có dữ liệu" : "trống"}, ${width}px: không xê dịch, không tràn ngang`, async ({ page, baseURL }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
        await page.setViewportSize({ width, height });
        await open(page, baseURL!, path, hasData);
        await expect((hasData ? ready : empty)(page)).toBeVisible();
        await page.waitForTimeout(800);
        expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
        expect(errors).toEqual([]);
      });
    }
  }
}

test("Đã lưu: ô lọc bật, tắt được; bỏ lưu thì số giảm và hoàn tác được", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/me/saved/", true);
  const rows = page.locator(".sv-row");
  await expect(rows).toHaveCount(2);
  const questions = page.getByRole("button", { name: /Câu hỏi phỏng vấn/ });
  await questions.click();
  await expect(questions).toHaveAttribute("aria-pressed", "true");
  await expect(rows).toHaveCount(1);
  await expect(page).toHaveURL(/kind=question/);
  await questions.click();
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: /Bỏ lưu: / }).first().click();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(rows).toHaveCount(2);
});

test("Bảng của tôi, chưa có bảng: chọn mẫu 6 tuần thì hộp tạo bảng mở đúng mẫu đó", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/me/boards/", false);
  await page.locator(".bh-start").first().click();
  await expect(page.getByRole("dialog").getByRole("radio", { name: /6 tuần/ })).toBeChecked();
});
