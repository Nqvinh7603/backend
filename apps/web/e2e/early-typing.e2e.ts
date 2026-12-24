import { expect, test, type Page } from "@playwright/test";

// Điện thoại chậm: người dùng gõ hay dán khi HTML đã hiện mà JS chưa chạy. Trước 24/12/2026 lần vẽ kế tiếp xoá sạch các ô đó. Ở đây giữ mọi
// file JS lại 1 giây rồi gõ ngay.
const JD = "Tuyển Java backend middle\nYêu cầu\n- Spring Boot, Redis, Kafka\n- 2 năm kinh nghiệm Java";

async function slowScripts(page: Page, path: string) {
  await page.route("**/api/**", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 401, json: { error: "unauthenticated" } }) : route.fulfill({ status: 204, body: "" })));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.goto(path, { waitUntil: "commit" });
}
const isRunning = (page: Page, selector: string) => page.evaluate((query) => Object.keys(document.querySelector(query) ?? {}).some((key) => key.startsWith("__react")), selector);

for (const [path, names] of [["/login/", ["email", "password"]], ["/signup/", ["name", "email", "password"]]] as const) {
  test(`${path}: chữ gõ trước khi trang chạy vẫn còn sau đó`, async ({ page }) => {
    await slowScripts(page, path);
    for (const name of names) await page.locator(`form input[name="${name}"]`).fill(`${name}@example.com`);
    expect(await isRunning(page, "form input")).toBe(false);
    await expect.poll(() => isRunning(page, "form input"), { timeout: 20_000 }).toBe(true);
    await page.waitForTimeout(1200);
    for (const name of names) await expect(page.locator(`form input[name="${name}"]`)).toHaveValue(`${name}@example.com`);
  });
}

test("/jd/: chữ đang gõ dở vẫn nằm trong ô, trang chưa tự đọc", async ({ page }) => {
  await slowScripts(page, "/jd/");
  await page.locator("#jd-text").fill("Java, Redis");
  expect(await isRunning(page, "#jd-text")).toBe(false);
  await expect.poll(() => isRunning(page, "#jd-text"), { timeout: 20_000 }).toBe(true);
  await page.waitForTimeout(800);
  await expect(page.locator("#jd-text")).toHaveValue("Java, Redis");
  await expect(page).not.toHaveURL(/[?&]k=/);
});

test("/jd/: tin tuyển dụng dán trước khi trang chạy vẫn ra lịch ôn", async ({ page }) => {
  await slowScripts(page, "/jd/");
  await page.locator("#jd-text").fill(JD);
  expect(await isRunning(page, "#jd-text")).toBe(false);
  await expect(page.locator(".jd-total")).toContainText("câu nên ôn", { timeout: 20_000 });
  await expect(page).toHaveURL(/[?&]k=[^&]*redis/);
  await expect(page.locator('mark[data-strength="must"]', { hasText: "Redis" })).toBeVisible();
});
