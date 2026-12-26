import { expect, test, type Page } from "@playwright/test";

// Trò "Năm 2026 của dân backend" (features/year-2026): chơi hết bằng chuột, bàn phím, vuốt, khi giảm chuyển động; link được chia sẻ và link
// hỏng; ảnh; không cuộn ngang; không gửi gì lên máy chủ.
const TOTAL = 12;
// Có, Có, Có, Không, … theo thứ tự hỏi. Bit 3 và 9 là Không.
const MASK = 0xfff & ~(1 << 3) & ~(1 << 9);
const RESULT = `1-${MASK.toString(16).padStart(3, "0")}`;
const isYes = (index: number) => ((MASK >> index) & 1) === 1;

async function open(page: Page, path = "/nam-2026/") {
  const writes: string[] = [];
  await page.route("**/api/**", (route) => {
    const request = route.request();
    if (request.method() !== "GET") writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    if (new URL(request.url()).pathname === "/api/me") return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: {} });
  });
  await page.goto(path);
  return writes;
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const progress = (page: Page, index: number) => expect(page.getByText(`Câu ${index} trên ${TOTAL}.`)).toBeAttached();

async function start(page: Page, key?: "Enter") {
  const begin = button(page, "Bắt đầu, 12 câu");
  // Trang dựng sẵn: bấm lại cho tới khi JavaScript nhận nút (nút biến mất là trò đã bắt đầu).
  await expect(async () => {
    if (await begin.isVisible()) await (key ? begin.press(key, { timeout: 1000 }) : begin.click({ timeout: 1000 }));
    await expect(begin).toHaveCount(0, { timeout: 500 });
  }).toPass();
  await progress(page, 1);
  // Nút mới nằm đúng chỗ nút cũ nên trò chơi bỏ qua cú chạm đúp.
  await page.waitForTimeout(400);
}

async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

async function finish(page: Page) {
  await button(page, "Xem danh hiệu").click({ timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trực đêm không lương");
  await expect(page.getByRole("list", { name: "Các commit trong năm" }).getByRole("listitem")).toHaveCount(TOTAL - 2);
}

test("chuột: chơi hết, tờ log in ra, kết quả, chia sẻ, làm lại", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const writes = await open(page);
  await start(page);
  for (let index = 0; index < TOTAL; index++) {
    await progress(page, index + 1);
    await button(page, isYes(index) ? "Có" : "Không").click();
  }
  await expect(button(page, "Xem luôn")).toBeVisible();
  await noSideScroll(page);
  await finish(page);
  await expect(page.getByRole("link", { name: "Tải ảnh" })).toHaveAttribute("href", `/card/nam-2026/vi/post/${RESULT}`);
  await expect(page.getByRole("link", { name: /2027 định đổi việc/ })).toHaveAttribute("href", "/jd/");
  await button(page, "Chia sẻ").click();
  await page.getByRole("menuitem").filter({ hasText: "Sao chép liên kết" }).click();
  await expect(page.getByText("Đã chép")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/share/nam-2026/${RESULT}/?ref=share`);
  await page.keyboard.press("Escape");
  await button(page, "Làm lại").click();
  await expect(button(page, "Bắt đầu, 12 câu")).toBeVisible();
  expect(writes.filter((write) => /nam-2026|funnel|share/.test(write))).toEqual([]);
});

test("bàn phím: Enter để bắt đầu, mũi tên trả lời, Enter xem kết quả", async ({ page }) => {
  await open(page);
  await start(page, "Enter");
  for (let index = 0; index < TOTAL; index++) {
    await progress(page, index + 1);
    await page.keyboard.press(isYes(index) ? "ArrowRight" : "ArrowLeft");
  }
  await expect(button(page, "Xem luôn")).toBeFocused();
  await page.waitForTimeout(400);
  await page.keyboard.press("Enter");
  await expect(button(page, "Xem danh hiệu")).toBeFocused();
  await page.waitForTimeout(400);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trực đêm không lương");
});

test("kéo thẻ: kéo ngắn thì về chỗ, kéo đủ xa thì tính là trả lời, không cuộn ngang ở 390", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await start(page);
  const drag = async (dx: number) => {
    const box = (await page.locator("[data-card=top]").boundingBox())!;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, box.y + 120);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, box.y + 124, { steps: 4 });
    await page.mouse.move(x + dx, box.y + 128, { steps: 4 });
    await noSideScroll(page);
    // Dừng tay rồi mới thả: tính theo quãng kéo, không theo tốc độ.
    await page.waitForTimeout(150);
    await page.mouse.move(x + dx, box.y + 129);
    await page.mouse.up();
  };
  await drag(40);
  await progress(page, 1);
  await drag(150);
  await progress(page, 2);
  await expect(page.locator("[data-dot='0']")).toBeAttached();
  await drag(-150);
  await progress(page, 3);
  await expect(page.locator("[data-dot='1']")).toHaveCount(0);
  await noSideScroll(page);
});

test("giảm chuyển động: chơi được đủ, tờ log hiện sẵn cả tờ", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await start(page);
  for (let index = 0; index < TOTAL; index++) {
    await progress(page, index + 1);
    await button(page, isYes(index) ? "Có" : "Không").click();
  }
  await expect(button(page, "Xem danh hiệu")).toBeVisible({ timeout: 1500 });
  await page.waitForTimeout(400);
  await finish(page);
  await noSideScroll(page);
});

test("toàn Không: git báo chưa có commit nào", async ({ page }) => {
  await open(page);
  await start(page);
  for (let index = 0; index < TOTAL; index++) {
    await progress(page, index + 1);
    await page.keyboard.press("ArrowLeft");
  }
  await button(page, "Xem danh hiệu").click({ timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lịch sử trống trơn");
  await expect(page.getByText("does not have any commits yet")).toBeVisible();
});

test("link được chia sẻ: thấy kết quả của bạn mình, noindex, bấm sang làm của mình", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, `/share/nam-2026/${RESULT}/?ref=share`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trực đêm không lương");
  await expect(page.locator("meta[name=robots]").first()).toHaveAttribute("content", /noindex/);
  await expect(page.locator("meta[property='og:image']").first()).toHaveAttribute("content", new RegExp(`/card/nam-2026/vi/og/${RESULT}$`));
  await noSideScroll(page);
  await page.getByRole("link", { name: "Làm của bạn" }).click();
  await expect(page).toHaveURL(/\/nam-2026\/$/);
  await expect(button(page, "Bắt đầu, 12 câu")).toBeVisible();
});

test("link hỏng thì về màn mở, đúng ngôn ngữ", async ({ page }) => {
  await open(page, "/share/nam-2026/1-zzz/");
  await expect(page).toHaveURL(/\/nam-2026\/$/);
  await expect(button(page, "Bắt đầu, 12 câu")).toBeVisible();
  await page.goto("/en/share/nam-2026/9-abc/");
  await expect(page).toHaveURL(/\/en\/nam-2026\/$/);
  await expect(button(page, "Start, 12 questions")).toBeVisible();
});

test("ảnh chia sẻ: đúng cỡ, kết quả hỏng thì 404", async ({ request }) => {
  for (const [format, width, height] of [["og", 1200, 630], ["post", 1080, 1350]] as const) {
    const response = await request.get(`/card/nam-2026/vi/${format}/${RESULT}`);
    expect(response.headers()["content-type"]).toBe("image/png");
    const png = await response.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
  }
  expect((await request.get("/card/nam-2026/vi/og/1-zzz")).status()).toBe(404);
  expect((await request.get("/card/nam-2026/vi/square/cover")).status()).toBe(404);
});
