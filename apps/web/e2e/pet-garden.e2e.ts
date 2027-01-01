import { expect, test, type Page } from "@playwright/test";

// Vườn linh thú (features/pet) với API giả: ai mở được trang, hái và cho ăn, con vật chạy quanh trang (không chạy ở trang mua,
// không che Otto, ngủ khi trang để yên, đứng yên khi giảm chuyển động), bố cục. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const GARDEN = "/me/garden/";
const DAY = 86_400_000;

type Garden = { got: Record<string, number>; fed: Record<string, number>; pick?: { id: string; at: number } };
type Setup = { flag?: boolean; garden?: Garden; due?: number; waiting?: number; theme?: string };

async function as(page: Page, baseURL: string, { flag = true, garden, due = 0, waiting = 0, theme = "light" }: Setup = {}) {
  await page.context().addCookies([{ name: "SESSION", value: flag ? "valid-pet-owner-1" : "valid-plain-1", url: baseURL }]);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().resourceType() === "eventsource") return route.fulfill({ contentType: "text/event-stream", body: "" });
    if (path === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Member", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "PRO", bypass: false, features: { petGarden: flag } } });
    if (path === "/api/progress") return route.fulfill({ json: { version: 1, data: null } });
    if (path === "/api/me/notifications/unread") return route.fulfill({ json: { count: 0, unread: 0 } });
    if (path === "/api/me/plan") return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: {} });
  });
  const ids = due + waiting ? Object.keys((await (await page.request.get(`${GARDEN}plants/`)).json()) as object) : [];
  const step = Math.max(1, Math.floor(ids.length / 9));
  const cards = Object.fromEntries(
    Array.from({ length: due + waiting }, (_, index) => {
      const box = (index % 4) + 1;
      return [ids[(index * step) % ids.length], { box, due: Date.now() + (index < due ? -DAY : ((index - due) % 5) + 1) * (index < due ? 1 : DAY), at: Date.now() - 9 * DAY }];
    }),
  );
  await page.addInitScript(
    ([store, value]) => {
      localStorage.setItem("theme", value);
      if (!localStorage.getItem("vinhnq-progress")) localStorage.setItem("vinhnq-progress", store);
      const state = window as unknown as { __cls: number; __frames: number };
      state.__cls = 0;
      state.__frames = 0;
      const request = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => {
        state.__frames += 1;
        return request(callback);
      };
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) state.__cls += entry.value;
        }).observe({ type: "layout-shift", buffered: true });
      } catch {
        // WebKit không đo layout-shift.
      }
    },
    [JSON.stringify({ version: 1, nodes: {}, reading: {}, cards, ...(garden ? { garden } : {}) }), theme] as const,
  );
}

const saved = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("vinhnq-progress") ?? "{}") as { garden?: Garden }).garden);
const raised = (id: string, fed: number, got = fed): Garden => ({ got: { "2026-01-01": got }, fed: { [`2026-01-01:${id}`]: fed }, pick: { id, at: 1 } });

test("Given no flag, When a member or a guest opens the garden, Then it is a plain 404", async ({ page, baseURL, request }) => {
  await as(page, baseURL!, { flag: false });
  for (const path of [GARDEN, `/en${GARDEN}`, `${GARDEN}plants/`, "/me/garden.rsc"]) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(404);
    expect(response.headers()["cache-control"], path).toContain("no-store");
    expect((await request.get(path, { maxRedirects: 0 })).status(), `guest ${path}`).toBe(404);
  }
  await page.goto("/interview/");
  await expect(page.locator(".otto-button")).toBeVisible();
  await expect(page.locator(".pet-layer")).toHaveCount(0);
  expect(await saved(page)).toBeUndefined();
});

test("Given a new garden, When a zodiac animal is found by birth year and fed, Then the newborn grows out of its bed and nothing keeps the year", async ({ page, baseURL }) => {
  await as(page, baseURL!, { garden: { got: { "2026-01-01": 4 }, fed: {} } });
  await page.goto(GARDEN);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("heading", { name: "Chọn một con để nuôi" })).toBeVisible();
  await page.getByLabel("Năm sinh").fill("12");
  await page.getByRole("button", { name: "Xem con giáp" }).click();
  await expect(page.getByText("Nhập năm sinh đủ 4 số")).toBeVisible();
  await page.getByLabel("Năm sinh").fill("1999");
  await page.getByRole("button", { name: "Xem con giáp" }).click();
  await expect(page.getByText("1999 tuổi Mão, con mèo")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mèo sơ sinh" })).toBeVisible();
  await expect(page.getByText("Còn 3 phần ăn nữa thì đủ sức ra khỏi ổ")).toBeVisible();
  await expect(page.locator("#main")).not.toContainText("Trứng");
  const feed = page.getByRole("button", { name: "Cho ăn" });
  for (let i = 0; i < 3; i++) await feed.click();
  await expect(page.getByRole("heading", { name: "Mèo con" })).toBeVisible();
  await expect(page.locator(".pet-layer [data-p=front]")).toHaveCount(1);
  await feed.click();
  await expect(feed).toBeDisabled();
  const garden = await saved(page);
  expect(Object.values(garden!.fed)).toEqual([4]);
  expect(garden!.pick!.id).toBe("mao");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain("1999");
});

test("Given a member who never opened the garden, When a pet is picked and fed the gift, Then it grows and roams, and the gift comes only once", async ({ page, baseURL }) => {
  await as(page, baseURL!);
  await page.goto(GARDEN);
  await expect(page.getByText("Có sẵn 3 phần ăn")).toBeVisible();
  await page.getByRole("button", { name: /Tuất, chó/ }).click();
  await expect(page.getByRole("heading", { name: "Chó sơ sinh" })).toBeVisible();
  const feed = page.getByRole("button", { name: "Cho ăn" });
  for (let i = 0; i < 3; i++) await feed.click();
  await expect(page.getByRole("heading", { name: "Chó con" })).toBeVisible();
  await expect(feed).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Chó con" })).toBeVisible();
  await expect(feed).toBeDisabled();
  await expect(page.locator(".pet-box")).toBeVisible();
});

test("Given an egg layer and a live-born pet, When each is touched, Then the egg answers and the cub opens its eyes, then sleeps again", async ({ page, baseURL }) => {
  await as(page, baseURL!, { garden: { got: { "2026-01-01": 3 }, fed: {}, pick: { id: "rong", at: 1 } } });
  await page.goto(GARDEN);
  await expect(page.getByRole("heading", { name: "Trứng rồng" })).toBeVisible();
  await expect(page.getByText("Còn 3 phần ăn nữa thì nở")).toBeVisible();
  await expect(page.locator(".pet-box [data-p=egg]")).toHaveCount(1);
  await page.getByRole("button", { name: /Tuất, chó/ }).click();
  await expect(page.getByRole("heading", { name: "Chó sơ sinh" })).toBeVisible();
  const open = page.locator(".pet-box [data-p=open]");
  await expect(open).toHaveAttribute("display", "none");
  await page.locator(".pet-box [data-p=face]").click({ force: true });
  await expect(open).toHaveAttribute("display", "inline");
  await expect(open).toHaveAttribute("display", "none", { timeout: 9_000 });
  const feed = page.getByRole("button", { name: "Cho ăn" });
  for (let i = 0; i < 3; i++) await feed.click();
  await expect(page.getByRole("heading", { name: "Chó con" })).toBeVisible();
  await expect(page.locator(".pet-layer").getByText("chào bạn")).toBeVisible({ timeout: 8_000 });
});

test("Given ripe plants, When one is reviewed and remembered, Then there is one meal to feed", async ({ page, baseURL }) => {
  await as(page, baseURL!, { garden: raised("rong", 20), due: 2, waiting: 3 });
  await page.goto(GARDEN);
  await expect(page.getByText("2 cây chín, 3 cây đang lớn.")).toBeVisible();
  await expect(page.locator("a.pet-plot")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Cho ăn" })).toBeDisabled();
  await page.getByRole("link", { name: "Ôn và hái" }).click();
  await page.getByRole("button", { name: /^Ôn \d+ câu/ }).click();
  await page.getByRole("button", { name: /Hiện đáp án/ }).click();
  await page.getByRole("button", { name: /^Nhớ/ }).click();
  await page.goto(GARDEN);
  await expect(page.getByText("1 cây chín, 4 cây đang lớn.")).toBeVisible();
  await page.getByRole("button", { name: "Cho ăn" }).click();
  await expect(page.getByRole("button", { name: "Cho ăn" })).toBeDisabled();
});

test("Given a pet, Then it roams normal pages, stays out of checkout and focused screens, and can be hidden and brought back", async ({ page, baseURL }) => {
  await as(page, baseURL!, { garden: raised("ty", 20) });
  await page.goto("/pro/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator(".pet-layer")).toHaveCount(0);
  await page.goto("/interview/");
  const pet = page.locator(".pet-box");
  await expect(pet).toBeVisible();
  // Màn làm bài và trình đọc câu hỏi: con vật ẩn hẳn, vòng lặp dừng; ra khỏi đó thì hiện lại.
  await page.evaluate(() => document.body.toggleAttribute("data-workspace", true));
  await expect(pet).toBeHidden();
  await page.evaluate(() => document.body.toggleAttribute("data-workspace", false));
  await page.mouse.move(400, 300);
  await expect(pet).toBeVisible();
  // Bấm một cái: bảng nhỏ có Vườn và Ẩn, con vật đứng yên cho người xem bấm.
  await pet.locator("[data-p=torso], [data-p=face]").locator("visible=true").first().click({ force: true });
  const menu = page.getByRole("group", { name: "Linh thú" });
  await expect(menu.getByRole("link", { name: "Vườn" })).toHaveAttribute("href", GARDEN);
  await menu.getByRole("button", { name: "Ẩn" }).click();
  await expect(page.locator(".pet-layer")).toHaveCount(0);
  await page.goto(GARDEN);
  const roam = page.getByRole("switch", { name: "Cho chạy quanh trang" });
  await expect(roam).not.toBeChecked();
  await expect(page.locator(".pet-layer")).toHaveCount(0);
  await roam.click();
  await expect(pet).toBeVisible();
});

for (const width of [390, 1440])
  test(`Given ${width}px, When the pet roams and shows off for a while, Then it never covers Otto and never leaves the screen`, async ({ page, baseURL }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 844 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await as(page, baseURL!, { garden: raised("ngo", 20), due: 3, waiting: 5 });
    await page.goto(GARDEN);
    await expect(page.locator(".pet-box")).toBeVisible();
    const otto = (await page.locator(".otto-button").boundingBox())!;
    for (let i = 0; i < 60; i++) {
      if (i % 15 === 5) await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent?.startsWith("Trổ tài"))?.click());
      const boxes = await page.locator(".pet-box").evaluate((box) => [...box.querySelectorAll("[data-p=head], [data-p=torso], [data-p=leg]")].map((node) => node.getBoundingClientRect()).filter((rect) => rect.width > 0).map((rect) => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom })));
      for (const box of boxes) {
        const isOver = box.right > otto.x && box.left < otto.x + otto.width && box.bottom > otto.y && box.top < otto.y + otto.height;
        expect(isOver, JSON.stringify({ box, otto })).toBe(false);
        expect(box.left).toBeGreaterThan(-12);
      }
      await page.waitForTimeout(200);
    }
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

test("Given a pet, When it is double-clicked, Then it shows its skill; When it is thrown right, Then it lands clear of Otto", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await as(page, baseURL!, { garden: raised("dau", 20) });
  await page.goto("/interview/");
  const pet = page.locator(".pet-box");
  await expect(pet).toBeVisible();
  const grip = async () => {
    const box = (await pet.locator("[data-p=torso], [data-p=face]").locator("visible=true").first().boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  // Chạm một cái cho nó đứng lại rồi mới bấm đúp, để chuột không trượt.
  await page.mouse.click(...(await grip()));
  await expect(page.getByRole("group", { name: "Linh thú" })).toBeVisible();
  await page.waitForTimeout(700);
  await page.mouse.dblclick(...(await grip()));
  await expect(page.locator(".pet-layer").getByText("Ò ó o o")).toBeVisible();
  await page.waitForTimeout(4_000);
  const [x, y] = await grip();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(1_000, 500, { steps: 4 });
  await page.mouse.move(1_420, 480, { steps: 3 });
  await page.mouse.up();
  await page.waitForTimeout(2_500);
  const otto = (await page.locator(".otto-button").boundingBox())!;
  const [landed] = await grip();
  expect(landed).toBeLessThan(otto.x);
});

test("Given a page left alone, Then the pet falls asleep, its loop stops, and moving the mouse wakes it", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await as(page, baseURL!, { garden: raised("suu", 20) });
  await page.goto("/interview/");
  await expect(page.locator(".pet-box")).toBeVisible();
  await page.mouse.move(300, 300);
  await page.clock.runFor(70_000);
  const frames = () => page.evaluate(() => (window as unknown as { __frames: number }).__frames);
  const asleep = await frames();
  expect(asleep).toBeGreaterThan(100);
  await page.clock.runFor(5_000);
  expect((await frames()) - asleep).toBeLessThan(10);
  await page.mouse.move(420, 320);
  await page.clock.runFor(1_000);
  expect((await frames()) - asleep).toBeGreaterThan(20);
});

test("Given reduced motion, Then the pet sits still with no loop and still answers a tap", async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await as(page, baseURL!, { garden: raised("lan", 20) });
  await page.goto("/interview/");
  const pet = page.locator(".pet-box");
  await expect(pet).toBeVisible();
  await page.waitForTimeout(800);
  const look = () => pet.evaluate((box) => box.outerHTML);
  const before = await look();
  const frames = await page.evaluate(() => (window as unknown as { __frames: number }).__frames);
  await page.mouse.move(500, 300);
  await page.waitForTimeout(1_500);
  expect(await look()).toBe(before);
  expect((await page.evaluate(() => (window as unknown as { __frames: number }).__frames)) - frames).toBeLessThan(10);
  await pet.locator("[data-p=face]").locator("visible=true").first().click({ force: true });
  await expect(page.getByRole("group", { name: "Linh thú" }).getByRole("button", { name: "Ẩn" })).toBeVisible();
});

for (const [width, dpr] of [[390, 2], [1243, 1.8], [1440, 1], [1920, 1]] as const)
  for (const theme of ["light", "dark"])
    test(`layout ${width} ${theme}: no horizontal scroll, CLS < 0.05`, async ({ browser, baseURL }) => {
      test.setTimeout(60_000);
      for (const [name, setup, path] of [
        ["garden", { garden: raised("rong", 22, 25), due: 4, waiting: 9 }, GARDEN],
        ["empty", {}, GARDEN],
        ["en", { garden: raised("phuong", 5, 6), due: 1, waiting: 2 }, `/en${GARDEN}`],
      ] as [string, Setup, string][]) {
        const context = await browser.newContext({ baseURL, viewport: { width, height: width < 600 ? 844 : 900 }, deviceScaleFactor: dpr, locale: "vi-VN" });
        const page = await context.newPage();
        await as(page, baseURL!, { ...setup, theme });
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.waitForTimeout(1_800);
        const { overflow, cls } = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, cls: (window as unknown as { __cls: number }).__cls }));
        if (SHOTS) {
          await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
          await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}-full.png`, fullPage: true });
        }
        expect(overflow, `${name} overflow`).toBeLessThanOrEqual(0);
        expect(cls, `${name} CLS`).toBeLessThan(0.05);
        await context.close();
      }
    });
