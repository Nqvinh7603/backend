import { expect, test, type Page } from "@playwright/test";

// Mentor 1:1 (/mentor/): tờ giấy sáu chặng và form "Đăng ký nói chuyện". Mọi /api là giả.
const WIDTHS = [[390, 844], [1243, 800], [1440, 900], [1920, 1080]] as const;
const GOAL = "Đang làm Java một năm, sắp phỏng vấn, cần ôn SQL và luyện nói";

type Sent = { path: string; body: string };
async function open(page: Page, baseURL: string, path: string, { isMember = false, status = 201 } = {}) {
  const sent: Sent[] = [];
  const answer = { status };
  if (isMember) await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.addInitScript((audience) => {
    localStorage.setItem("sr-banner-audience", audience);
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  }, isMember ? "FREE" : "GUEST");
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const api = new URL(request.url()).pathname.replace(/^\/api/, "");
    if (request.method() !== "GET") sent.push({ path: api, body: request.postData() ?? "" });
    if (api === "/me") return isMember ? route.fulfill({ json: { id: 9, email: "member@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER" } }) : route.fulfill({ status: 401, json: {} });
    if (api === "/bug-reports") return route.fulfill({ status: answer.status, json: answer.status === 201 ? { id: 12 } : { code: "x" } });
    return request.method() === "GET" ? route.fulfill({ status: 404, json: {} }) : route.fulfill({ status: 204 });
  });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const to = (target: string) => sent.filter((item) => item.path === target).map((item) => JSON.parse(item.body));
  return { requests: () => to("/bug-reports"), guestEvents: () => to("/funnel/guest").map(({ event }) => event), memberEvents: () => to("/funnel/events").map(({ event }) => event), answer };
}

const form = (page: Page) => page.locator("#mentor-form");
const send = (page: Page) => form(page).getByRole("button", { name: "Gửi đăng ký" });
async function fill(page: Page) {
  await page.getByLabel("Bạn muốn đạt được gì?").fill(GOAL);
  await page.getByRole("button", { name: "1–3 tháng tới" }).click();
  await page.getByLabel("Email", { exact: true }).fill("minhanh@example.com");
}

for (const [width, height] of WIDTHS) {
  test(`Given a guest at ${width}px, When they look through the parts and send the form, Then nothing overflows, jumps or changes height`, async ({ page, baseURL }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height });
    await open(page, baseURL!, "/mentor/");
    const paper = page.locator(".mt-paper");
    const before = await paper.boundingBox();
    for (const name of [/^Tuần 5–6/, /^Tuần 11–12/]) {
      await page.getByRole("tab", { name }).click();
      await expect(page.getByRole("tabpanel", { name })).toBeVisible();
      expect(await paper.boundingBox()).toEqual(before);
    }
    await fill(page);
    await send(page).click();
    await expect(page.getByRole("heading", { name: "Đã nhận đăng ký" })).toBeInViewport();
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    expect(errors).toEqual([]);
  });
}

test("Given a guest, When the form is sent, Then the admin gets a MENTOR request, the page names the address and both steps are counted once", async ({ page, baseURL }) => {
  const { requests, guestEvents } = await open(page, baseURL!, "/mentor/");
  await expect.poll(guestEvents).toEqual(["mentor_viewed"]);
  await fill(page);
  await page.getByLabel("Zalo, Threads hoặc Discord").fill("Discord: minhanh");
  await page.getByLabel("Link CV, LinkedIn hoặc GitHub").fill("github.com/minhanh");
  await send(page).click();
  await expect(page.getByRole("heading", { name: "Đã nhận đăng ký" })).toBeFocused();
  await expect(form(page)).toContainText("SteelReed sẽ trả lời qua minhanh@example.com.");
  expect(requests()).toHaveLength(1);
  expect(requests()[0]).toMatchObject({ kind: "MENTOR", message: GOAL, steps: "Cần khi nào: 1–3 tháng tới\nNhắn tin: Discord: minhanh\nCV hoặc hồ sơ: https://github.com/minhanh", email: "minhanh@example.com", context: { url: "/mentor/", locale: "vi" } });
  await expect.poll(guestEvents).toEqual(["mentor_viewed", "mentor_sent"]);
});

test("Given a request sent with a wrong address, When 'Sửa và gửi lại' is pressed, Then the text is still there and the cursor is in the email field", async ({ page, baseURL }) => {
  const { requests } = await open(page, baseURL!, "/mentor/");
  await fill(page);
  await send(page).click();
  await page.getByRole("button", { name: "Sửa và gửi lại" }).click();
  const email = page.getByLabel("Email", { exact: true });
  await expect(email).toBeFocused();
  await expect(page.getByLabel("Bạn muốn đạt được gì?")).toHaveValue(GOAL);
  await email.fill("minhanh.moi@example.com");
  await send(page).click();
  await expect(form(page)).toContainText("minhanh.moi@example.com");
  expect(requests().map(({ email }) => email)).toEqual(["minhanh@example.com", "minhanh.moi@example.com"]);
});

test("Given an empty form, When it is sent, Then each required field says what is missing, the first one gets the cursor and nothing leaves the page", async ({ page, baseURL }) => {
  const { requests } = await open(page, baseURL!, "/mentor/");
  await send(page).click();
  const goal = page.getByLabel("Bạn muốn đạt được gì?");
  await expect(goal).toBeFocused();
  await expect(goal).toHaveAccessibleDescription("Viết ít nhất 10 ký tự về điều bạn cần.");
  await expect(page.getByRole("group", { name: "Bạn cần khi nào?" })).toHaveAccessibleDescription("Chọn một mốc thời gian.");
  await expect(page.getByLabel("Email", { exact: true })).toHaveAccessibleDescription(/Email chưa đúng/);
  await fill(page);
  await expect(form(page).locator("[data-wrong]")).toHaveCount(0);
  await page.getByLabel("Link CV, LinkedIn hoặc GitHub").fill("khong phai link");
  await send(page).click();
  await expect(page.getByLabel("Link CV, LinkedIn hoặc GitHub")).toBeFocused();
  await expect(form(page)).toContainText("Link chưa đúng");
  expect(requests()).toEqual([]);
});

test("Given the hourly limit, then an error, When the form is sent, Then the page says which one it is, keeps the text and lets them send again", async ({ page, baseURL }) => {
  const { requests, answer } = await open(page, baseURL!, "/mentor/", { status: 429 });
  await fill(page);
  await send(page).click();
  const alert = form(page).getByRole("alert");
  await expect(alert).toContainText("Đã có 5 lần gửi trong một giờ qua");
  await expect(alert.getByRole("link", { name: "contact@steelreed.com" })).toHaveAttribute("href", "mailto:contact@steelreed.com");
  answer.status = 500;
  await send(page).click();
  await expect(alert).toContainText("Chưa gửi được");
  await expect(page.getByLabel("Bạn muốn đạt được gì?")).toHaveValue(GOAL);
  answer.status = 201;
  await send(page).click();
  await expect(page.getByRole("heading", { name: "Đã nhận đăng ký" })).toBeVisible();
  expect(requests()).toHaveLength(3);
});

test("Given a signed-in member, Then their address is filled in and the steps are counted as a member", async ({ page, baseURL }) => {
  const { requests, guestEvents, memberEvents } = await open(page, baseURL!, "/mentor/", { isMember: true });
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("member@example.com");
  await page.getByLabel("Bạn muốn đạt được gì?").fill(GOAL);
  await page.getByRole("button", { name: "Chưa gấp" }).click();
  await send(page).click();
  await expect(form(page)).toContainText("member@example.com");
  expect(requests()[0]).toMatchObject({ email: "member@example.com", steps: "Cần khi nào: Chưa gấp" });
  await expect.poll(memberEvents).toEqual(["mentor_viewed", "mentor_sent"]);
  expect(guestEvents()).toEqual([]);
});

test("Given the English page, Then the form is in English and the admin still reads the answers in Vietnamese", async ({ page, baseURL }) => {
  const { requests } = await open(page, baseURL!, "/en/mentor/");
  await page.getByLabel("What do you want to get to?").fill("One year of Java, interviews are close");
  await page.getByRole("button", { name: "This month" }).click();
  await page.getByLabel("Email", { exact: true }).fill("minhanh@example.com");
  await form(page).getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  expect(requests()[0]).toMatchObject({ kind: "MENTOR", steps: "Cần khi nào: Trong tháng này", context: { url: "/en/mentor/", locale: "en" } });
});

test("Given only a keyboard, Then the arrow keys move through the six parts and only the open one is read", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/mentor/");
  await page.getByRole("tab", { name: /^Tuần 1–2/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /^Tuần 3–4/ })).toBeFocused();
  await expect(page.getByRole("tabpanel")).toHaveCount(1);
  await expect(page.getByRole("tabpanel")).toContainText("SQL, transaction, JPA");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: /^Tuần 11–12/ })).toHaveAttribute("aria-selected", "true");
});

test("Given the two buttons on top, Then they lead to the form and to the twelve weeks", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/mentor/");
  await page.getByRole("link", { name: "Đăng ký nói chuyện" }).click();
  await expect(page.getByRole("heading", { name: "Đăng ký nói chuyện" })).toBeInViewport();
  await page.getByRole("link", { name: "Xem 12 tuần" }).click();
  await expect(page.getByRole("heading", { name: "12 tuần, sáu chặng" })).toBeInViewport();
});

test("Given another page of the site, Then the menu, the footer and the plans page lead here", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/pro/");
  await expect(page.getByRole("complementary").getByRole("link", { name: "Mentor 1:1" })).toHaveAttribute("href", "/mentor/");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Mentor 1:1" })).toHaveAttribute("href", "/mentor/");
  await expect(page.getByRole("main").getByRole("link", { name: "Xem Mentor 1:1" })).toHaveAttribute("href", "/mentor/");
});
