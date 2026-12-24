import { expect, test, type Page } from "@playwright/test";

// Turnstile trên form đăng nhập / quên mật khẩu, với site key thử của Cloudflare (script thật từ challenges.cloudflare.com,
// cần mạng) và API giả chặn /api/** trong trình duyệt.
//   1x00000000000000000000AA luôn qua (token XXXX.DUMMY.TOKEN.XXXX), 2x00000000000000000000AB luôn trượt.
const PASS_KEY = "1x00000000000000000000AA";
const FAIL_KEY = "2x00000000000000000000AB";
const DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

type Sent = { path: string; body: Record<string, unknown> };

async function mockAuthApi(page: Page, siteKey: string | null, answer: (sent: Sent) => { status: number; body?: unknown }) {
  const sent: Sent[] = [];
  // Chỉ /api của site: glob "**/api/**" còn bắt cả request của khung Cloudflare (đường dẫn của nó cũng có /api/).
  await page.route((url) => url.hostname === "localhost" && url.pathname.startsWith("/api/"), async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/turnstile") return route.fulfill({ json: { siteKey } });
    // Beacon đếm lượt vào (features/acquisition, POST /api/landings) chạy ở mọi trang: không phải form gửi, không ghi vào `sent`.
    if (path === "/api/landings") return route.fulfill({ status: 204 });
    if (request.method() === "POST") {
      const entry = { path, body: JSON.parse(request.postData() ?? "{}") as Record<string, unknown> };
      sent.push(entry);
      const { status, body } = answer(entry);
      return route.fulfill({ status, contentType: "application/problem+json", body: body === undefined ? "" : JSON.stringify(body) });
    }
    return route.fulfill({ status: 401, contentType: "application/problem+json", body: JSON.stringify({ status: 401, error: "unauthenticated" }) });
  });
  return sent;
}

// Widget nằm trong shadow root đóng của Cloudflare: đợi khung (frame) của nó, hoặc ô ẩn cf-turnstile-response có token.
const widgetLoaded = (page: Page) => expect.poll(() => page.frames().some((frame) => frame.url().includes("challenges.cloudflare.com")), { timeout: 20_000 }).toBe(true);
const tokenReady = (page: Page) => expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(DUMMY_TOKEN, { timeout: 20_000 });

test("Given the always-pass key, When signing in, Then the token goes with the login and the widget resets after a failure", async ({ page }) => {
  const sent = await mockAuthApi(page, PASS_KEY, () => ({ status: 401, body: { status: 401, error: "invalid_credentials", detail: "x" } }));
  await page.goto("/login/");
  await tokenReady(page);

  await page.getByLabel("Email").fill("nam@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("sai mat khau");
  // Token thử có ngay khi widget xong; gửi tới lúc API nhận được token.
  await expect(async () => {
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    expect(sent.at(-1)?.body.turnstileToken).toBe(DUMMY_TOKEN);
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole("alert").filter({ hasText: "Email hoặc mật khẩu không đúng" })).toBeVisible();
  // Sau lần gửi hỏng, widget được reset và có token mới cho lần sau.
  await expect(async () => {
    const before = sent.length;
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    expect(sent.length).toBe(before + 1);
    expect(sent.at(-1)?.body.turnstileToken).toBe(DUMMY_TOKEN);
  }).toPass({ timeout: 20_000 });
});

test("Given the server rejects the token, When signing in, Then a bot-check error shows", async ({ page }) => {
  await mockAuthApi(page, PASS_KEY, () => ({ status: 400, body: { status: 400, error: "turnstile_failed", detail: "x" } }));
  await page.goto("/login/");
  await tokenReady(page);
  await page.getByLabel("Email").fill("nam@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("whatever123");
  await expect(async () => {
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Bước kiểm tra chống bot chưa qua" })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
});

test("Given the always-fail key, When submitting forgot-password, Then nothing is sent and the form asks to finish the check", async ({ page }) => {
  const sent = await mockAuthApi(page, FAIL_KEY, () => ({ status: 202 }));
  await page.goto("/forgot-password/");
  await widgetLoaded(page);
  await page.getByLabel("Email").fill("nam@example.com");
  await page.getByRole("button", { name: "Gửi liên kết" }).click();
  await expect(page.getByText("Đợi bước kiểm tra chống bot xong")).toBeVisible();
  await expect(page.getByRole("group", { name: "Kiểm tra chống bot" })).toBeFocused();
  expect(sent).toHaveLength(0);
});

test("Given Turnstile is off, When signing in, Then no widget, no Cloudflare script and no token", async ({ page }) => {
  const sent = await mockAuthApi(page, null, () => ({ status: 401, body: { status: 401, error: "invalid_credentials" } }));
  // Form hỏi site key sau khi hydrate: đợi câu trả lời rồi mới gõ, không thì React xoá chữ gõ trước lúc hydrate.
  const hydrated = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/turnstile");
  await page.goto("/login/");
  await hydrated;
  await page.getByLabel("Email").fill("nam@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("whatever123");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email hoặc mật khẩu không đúng" })).toBeVisible();
  expect(sent.at(-1)?.body).not.toHaveProperty("turnstileToken");
  expect(await page.locator('script[src*="challenges.cloudflare.com"]').count()).toBe(0);
});

test("Given a page without auth forms, Then the Cloudflare script is not loaded", async ({ page }) => {
  await mockAuthApi(page, PASS_KEY, () => ({ status: 401 }));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(await page.locator('script[src*="challenges.cloudflare.com"]').count()).toBe(0);
});
