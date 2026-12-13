import { expect, test, type Page, type Route } from "@playwright/test";

// Lỗi 13/12/2026 (chủ dự án, prod 1600×900): đổi tab Viết code ↔ Review PR thì tên trang và hàng tab tụt xuống ~50px,
// gạch chân tab rời khỏi chữ, danh sách thành khung chờ mỗi lần quay lại tab. Kiểm: hàng tab đứng yên suốt lúc đổi tab
// (kể cả khi danh sách Review PR đang tải chậm), gạch chân dính đáy tab đang chọn, quay lại tab thì không tải lại từ đầu.
const reviewItems = Array.from({ length: 12 }, (_, i) => ({ slug: `pr-${i}`, order: i, level: "JUNIOR", topic: "java", minutes: 15, title: { vi: `PR số ${i}`, en: `PR ${i}` }, files: 3, attempts: 0, best: 0 }));

async function mock(page: Page, baseURL: string) {
  const state = { reviewCalls: 0 };
  await page.context().addCookies([{ name: "SESSION", value: "valid-owner-e2e", url: baseURL }]);
  const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/**", async (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    if (p === "/me") return json(route, { id: 1, email: "owner@example.com", name: "Chủ site", role: { key: "OWNER", name: "Owner", rank: 100 }, permissions: [], tier: "PRO", features: { reviewPr: true, incidentLabs: true } });
    if (p === "/review-pr") {
      state.reviewCalls++;
      // Chậm như prod: đủ lâu để đo bố cục trong lúc đang tải.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return json(route, { items: reviewItems });
    }
    if (p === "/incident-labs") return json(route, { items: [] });
    if (p === "/code/exercises") return json(route, []);
    return json(route, {});
  });
  return state;
}

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

test("Given the owner on Bài tập at 1600 wide, When switching Viết code ↔ Review PR, Then the header and tab bar never move and the underline stays on the active tab", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const state = await mock(page, baseURL!);
  await page.goto("/project/");
  const tabs = page.getByRole("navigation", { name: "Loại bài tập" });
  await expect(tabs).toBeVisible();
  const header = await box(page, "h1");
  const bar = (await tabs.boundingBox())!;

  const indicatorOnActive = async () => {
    const active = (await tabs.locator('[aria-current="page"]').boundingBox())!;
    const line = (await tabs.locator(".slide-indicator").boundingBox())!;
    expect(Math.abs(line.y + line.height - (active.y + active.height))).toBeLessThanOrEqual(2);
  };

  await tabs.getByRole("link", { name: "Review PR" }).click();
  await expect(page.getByRole("region", { name: "Review PR" }).locator('[aria-busy="true"]')).toBeVisible();
  // Đang tải: không gì ở đầu trang xê dịch.
  expect(await box(page, "h1")).toEqual(header);
  expect(await tabs.boundingBox()).toEqual(bar);
  await indicatorOnActive();
  await expect(page.getByText("PR số 0")).toBeVisible();
  expect(await tabs.boundingBox()).toEqual(bar);

  await tabs.getByRole("link", { name: "Viết code" }).click();
  await expect(tabs.locator('[aria-current="page"]')).toHaveText("Viết code");
  expect(await tabs.boundingBox()).toEqual(bar);

  // Quay lại: danh sách hiện ngay (bản đã có), tải lại ở nền không hiện khung chờ.
  await tabs.getByRole("link", { name: "Review PR" }).click();
  await expect(page.getByText("PR số 0")).toBeVisible({ timeout: 500 });
  await expect(page.getByRole("region", { name: "Review PR" }).locator('[aria-busy="true"]')).toHaveCount(0);
  expect(await box(page, "h1")).toEqual(header);
  expect(await tabs.boundingBox()).toEqual(bar);
  await indicatorOnActive();
  await expect.poll(() => state.reviewCalls).toBe(2);
});
