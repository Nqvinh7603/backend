import { expect, test, type Page } from "@playwright/test";

// Lướt nhanh và Trắc nghiệm chỉ lấy câu hay hỏi (26/12/2026): chỗ đang học ở bộ câu cũ được quy đổi, kể cả khi /api/me về chậm.
const me = { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [] };

async function setup(page: Page, baseURL: string, { user, stored = {} }: { user: object | null; stored?: Record<string, unknown> }) {
  if (user) await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  let answerMe = () => {};
  const gate = new Promise<void>((resolve) => (answerMe = resolve));
  await page.route("**/api/**", (route) => route.fulfill({ status: 404, json: {} }));
  await page.route("**/api/me", async (route) => {
    await gate;
    await route.fulfill(user ? { json: user } : { status: 401, json: {} });
  });
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
  }, stored);
  return () => answerMe();
}

const entries = (page: Page, store: string) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, unknown>, store);
const counter = (page: Page) => page.locator("main span.font-semibold.tabular-nums").filter({ hasText: /^\d+ \/ \d+$/ });
const position = async (page: Page) => (await counter(page).innerText()).split(" / ").map(Number);
const pick = async (page: Page, name: RegExp) => {
  // Bấm trước khi trang hydrate thì menu không mở: bấm lại tới khi thấy lựa chọn.
  const option = page.getByRole("option", { name });
  await expect(async () => {
    if (!(await option.isVisible())) await page.getByRole("combobox", { name: "Chủ đề" }).click({ timeout: 1000 });
    await expect(option).toBeVisible({ timeout: 1000 });
  }).toPass();
  await option.click();
};

test("Pro bấm Câu sau lúc /api/me chưa về: không lưu gì, rồi về đúng chỗ cũ trong bộ câu Pro", async ({ page, baseURL }) => {
  const answerMe = await setup(page, baseURL!, { user: { ...me, tier: "PRO" }, stored: { "skim-position": { "all:all": 200 } } });
  await page.goto("/interview/skim/");
  const [, freeTotal] = await position(page);
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    expect((await position(page))[0]).toBeGreaterThan(1);
  }).toPass();
  expect(await entries(page, "skim-position")).toEqual({ "all:all": 200 });
  answerMe();
  await expect.poll(async () => (await position(page))[1]).toBeGreaterThan(freeTotal);
  const [at] = await position(page);
  expect(at).toBeGreaterThan(freeTotal);
  await page.keyboard.press("ArrowRight");
  expect((await entries(page, "skim-position"))["core:all:all"]).toBe(at);
});

test("Pro chưa có tiến độ bấm Câu sau lúc /api/me chưa về: vẫn đứng ở câu đó khi bộ câu dài ra", async ({ page, baseURL }) => {
  const answerMe = await setup(page, baseURL!, { user: { ...me, tier: "PRO" } });
  await page.goto("/interview/skim/");
  const [, freeTotal] = await position(page);
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    expect((await position(page))[0]).toBeGreaterThan(12);
  }).toPass({ intervals: [50] });
  const title = await page.locator(".skim-card h2").innerText();
  answerMe();
  await expect.poll(async () => (await position(page))[1]).toBeGreaterThan(freeTotal);
  await expect(page.locator(".skim-card h2")).toHaveText(title);
  expect((await entries(page, "skim-position"))["core:all:all"]).toBe((await position(page))[0] - 1);
});

test("Trả lời một câu rồi đổi bộ lọc lúc /api/me chưa về: câu đó vẫn được lưu", async ({ page, baseURL }) => {
  const answerMe = await setup(page, baseURL!, { user: me });
  await page.goto("/interview/quiz/");
  const options = page.getByRole("group", { name: "Các lựa chọn" });
  await options.getByRole("button").first().click();
  await expect(page.getByText(/^Đúng [01]\/1$/)).toBeVisible();
  await pick(page, /^Mở rộng: DevOps/);
  await expect(page.getByText("Đúng 0/0")).toBeVisible();
  expect(await entries(page, "quiz-progress")).toEqual({});
  answerMe();
  await expect.poll(async () => Object.keys(((await entries(page, "quiz-progress"))["core:all:all"] as { results: object } | undefined)?.results ?? {}).length).toBe(1);
  await pick(page, /^Mọi chủ đề/);
  await expect(page.getByText(/^Đúng [01]\/1$/)).toBeVisible();
});

for (const [path, store, button] of [["/interview/skim/", "skim-position", "Lướt lại từ đầu"], ["/interview/quiz/", "quiz-progress", "Làm lại từ đầu"]] as const)
  test(`Bấm ${button} lúc /api/me chưa về: không bị hoàn tác`, async ({ page, baseURL }) => {
    const setupWith = (index: number) => setup(page, baseURL!, { user: me, stored: { [store]: { "core:all:all": store === "skim-position" ? index : { index, results: { x: { ok: false, pick: 0 } } } } } });
    // Số câu miễn phí đổi theo kho câu: đọc từ trang trước, rồi đặt chỗ đã lưu ở cuối bộ.
    // Lướt nhanh cần đăng nhập.
    await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL! }]);
    await page.route("**/api/**", (route) => route.fulfill({ status: 401, json: {} }));
    await page.goto(path);
    const [, total] = await position(page);
    await page.unrouteAll();
    const answerMe = await setupWith(total);
    await page.goto(path);
    await page.getByRole("button", { name: button }).click();
    await expect.poll(async () => (await position(page))[0]).toBe(1);
    const done = page.waitForResponse("**/api/me");
    answerMe();
    await done;
    await expect.poll(async () => (await entries(page, store))["core:all:all"]).toEqual(store === "skim-position" ? 0 : { index: 0, results: {} });
    expect((await position(page))[0]).toBe(1);
  });

test("Câu mở rộng trả lời sai ở nhóm DevOps cũ hiện lại ở mục Mở rộng", async ({ page, baseURL }) => {
  const answerMe = await setup(page, baseURL!, { user: null });
  answerMe();
  await page.goto("/interview/quiz/");
  await pick(page, /^Mở rộng: DevOps/);
  const options = page.getByRole("group", { name: "Các lựa chọn" });
  await options.getByRole("button").first().click();
  const saved = (await entries(page, "quiz-progress"))["core:extended:devops:all"] as { results: Record<string, unknown> };
  const [first] = Object.keys(saved.results);
  expect(first).toBeTruthy();
  await page.evaluate((card) => localStorage.setItem("quiz-progress", JSON.stringify({ "devops-security:all": { index: 0, results: { [card]: { ok: false, pick: 0 } } } })), first);
  await page.reload();
  await pick(page, /^Mở rộng: DevOps/);
  await expect(page.getByText("Đúng 0/1")).toBeVisible();
  await expect(options.locator("[aria-pressed=true]")).toHaveCount(1);
});

test("Trang Phỏng vấn vẫn có mục tiếp tục khi máy chỉ có vị trí cũ", async ({ page, baseURL }) => {
  const answerMe = await setup(page, baseURL!, { user: me, stored: { "quiz-progress": { "all:all": { index: 20, results: {} } } } });
  answerMe();
  await page.goto("/interview/");
  await expect(page.getByRole("link", { name: /^Trắc nghiệm: đang ở câu \d+\/\d+$/ })).toBeVisible();
});

for (const path of ["/interview/quiz/", "/interview/skim/"])
  test(`Chưa có Pro chọn Mở rộng: Java Core ở ${path}: nói số câu mở khi có Pro và một nút sang Gói Pro`, async ({ page, baseURL }) => {
    const answerMe = await setup(page, baseURL!, { user: me });
    answerMe();
    await page.goto(path);
    await pick(page, /^Mở rộng: Java Core$/);
    await expect(page.getByRole("heading", { name: /^\d+ câu ở đây mở khi có Pro$/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Xem gói Pro", exact: true })).toHaveAttribute("href", "/pro/");
    await expect(page.getByText("Pro được ẩn")).toHaveCount(0);
  });
