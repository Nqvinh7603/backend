import { expect, test, type Page } from "@playwright/test";

// Chuông thông báo và /me/notifications/ với API giả. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const WIDTHS = [[390, 844], [1243, 800], [1440, 900], [1920, 1080]] as const;
type Item = { id: number; category: string; kind: string; title: string; body: string | null; href: string | null; createdAt: string; read: boolean };
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const seed = (): Item[] => [
  { id: 4, category: "community", kind: "comment_reply", title: "Minh trả lời trong bình luận của bạn", body: "Tên dễ nhầm thật. Stack ở đây cùng ý tưởng với cấu trúc stack.", href: "/posts/", createdAt: ago(0.1), read: false },
  { id: 3, category: "account", kind: "pro_granted", title: "Pro của bạn đã mở tới 25/03/2027", body: null, href: "/me/pro/", createdAt: ago(5), read: false },
  { id: 2, category: "news", kind: "announcement", title: "Tin rất dài " + "không_có_khoảng_trắng".repeat(8), body: null, href: null, createdAt: ago(30), read: true },
  { id: 1, category: "study", kind: "review_reminder", title: "12 thẻ tới hạn ôn hôm nay", body: null, href: "/interview/review/", createdAt: ago(80), read: true },
];

async function open(page: Page, baseURL: string, path: string, role: "member" | "guest" | "impersonated" = "member") {
  let items = seed();
  const writes: string[] = [];
  let emitted = false;
  if (role !== "guest") await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.addInitScript((audience) => {
    localStorage.setItem("sr-banner-audience", audience);
    const state = window as unknown as { __cls: number; __live: (type: string, data: unknown) => void };
    state.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) state.__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
    class FakeEventSource extends EventTarget {
      onerror = null;
      constructor() {
        super();
        state.__live = (type, data) => this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) }));
      }
      close() {}
    }
    (window as unknown as { EventSource: unknown }).EventSource = FakeEventSource;
  }, role === "guest" ? "GUEST" : "FREE");
  await page.route("**/api/me", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (role === "guest") return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Member", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER", impersonation: role === "impersonated" ? { startedAt: ago(0), expiresAt: ago(-1), actorName: "Owner" } : null } });
  });
  await page.route("**/api/me/notifications**", async (route) => handle(route));
  await page.route("**/api/me/notifications/**", async (route) => handle(route));
  async function handle(route: import("@playwright/test").Route) {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const unread = () => items.filter((item) => !item.read).length;
    if (method !== "GET") {
      writes.push(`${method} ${url.pathname.replace("/api/me/notifications", "")}${url.search}`);
      const id = Number(url.pathname.match(/\/(\d+)/)?.[1]);
      if (method === "DELETE") items = items.filter((item) => item.id !== id);
      else if (url.pathname.endsWith("/read")) items = items.map((item) => ((id ? item.id === id : item.id <= Number(url.searchParams.get("upTo"))) ? { ...item, read: true } : item));
      return route.fulfill({ status: 204 });
    }
    if (url.pathname.endsWith("/unread")) return route.fulfill({ json: { unread: unread() } });
    if (url.pathname.endsWith("/settings")) return route.fulfill({ json: ["study", "news", "community", "staff"].map((category) => ({ category, on: true })) });
    return route.fulfill({ json: { items: url.searchParams.get("unread") === "true" ? items.filter((item) => !item.read) : items, next: null, unread: unread() } });
  }
  await page.goto(path);
  return {
    writes,
    push: async (item: Item) => {
      expect(emitted).toBe(false);
      emitted = true;
      items = [item, ...items];
      await page.evaluate((id) => (window as unknown as { __live: (type: string, data: unknown) => void }).__live("notification", { id }), item.id);
    },
  };
}

const bell = (page: Page, unread: number) => page.getByRole("button", { name: unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo", exact: true });

test("Given a guest, Then there is no bell", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/posts/", "guest");
  await expect(page.locator("header").getByRole("link", { name: /Đăng ký/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Thông báo/ })).toHaveCount(0);
});

test("Given a member on any page, When something happens, Then the bell counts it and shows it without a reload", async ({ page, baseURL }) => {
  const { push, writes } = await open(page, baseURL!, "/posts/");
  await expect(bell(page, 2)).toBeVisible();
  await push({ id: 5, category: "community", kind: "comment_reply", title: "Lan trả lời trong bình luận của bạn", body: "Cảm ơn bạn", href: "/posts/", createdAt: ago(0), read: false });
  await expect(bell(page, 3)).toBeVisible();
  await expect(page.locator("[data-sonner-toast]").getByText("Lan trả lời trong bình luận của bạn")).toBeVisible();
  await bell(page, 3).click();
  const panel = page.getByRole("dialog", { name: "Thông báo" });
  await panel.getByRole("link", { name: /Pro của bạn đã mở/ }).click();
  await expect(page).toHaveURL(/\/me\/pro\//);
  await expect(bell(page, 2)).toBeVisible();
  expect(writes).toEqual(["POST /3/read"]);
});

test("Given unread ones, When all are marked as read, Then the count goes and the page switches a kind off", async ({ page, baseURL }) => {
  const { writes } = await open(page, baseURL!, "/me/notifications/");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(4);
  await page.getByRole("main").getByRole("button", { name: "Đánh dấu đã đọc hết" }).click();
  await expect(bell(page, 0)).toBeVisible();
  await page.getByRole("button", { name: /Xoá thông báo: 12 thẻ/ }).click();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);
  await page.getByRole("tab", { name: "Chưa đọc" }).click();
  await expect(page.getByText("Bạn đã đọc hết.")).toBeVisible();
  await page.getByRole("tab", { name: "Cài đặt" }).click();
  await expect(page.getByRole("switch")).toHaveCount(3);
  await page.getByRole("switch", { name: "Tin mới và ưu đãi" }).click();
  await expect.poll(() => writes).toEqual(["POST /read?upTo=4", "DELETE /1", "PUT /settings/news"]);
});

test("Given the owner signed in as a member, Then nothing can be changed", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/me/notifications/", "impersonated");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("main").getByRole("button", { name: /Xoá thông báo|đã đọc hết/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Cài đặt" }).click();
  await expect(page.getByRole("switch").first()).toBeDisabled();
});

for (const [width, height] of WIDTHS) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`Layout ${width} ${colorScheme}: page and panel stay inside, nothing jumps`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((theme) => localStorage.setItem("theme", theme), colorScheme);
      await open(page, baseURL!, "/me/notifications/");
      await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.locator("html")).toHaveClass(colorScheme === "dark" ? /dark/ : /^(?!.*dark)/);
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/page-${width}-${colorScheme}.png` });
      await bell(page, 2).click();
      const panel = page.getByRole("dialog", { name: "Thông báo" });
      await expect(panel.getByText("12 thẻ tới hạn ôn hôm nay")).toBeVisible();
      const box = (await panel.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/bell-${width}-${colorScheme}.png` });
      await panel.getByRole("link", { name: "Xem tất cả và cài đặt" }).click();
      await page.getByRole("tab", { name: "Cài đặt" }).click();
      await expect(page.getByRole("switch")).toHaveCount(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/settings-${width}-${colorScheme}.png` });
    });
  }
}
