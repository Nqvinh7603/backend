import { expect, test, type Page } from "@playwright/test";
import { waitUntilRunning } from "./running";

// Dán JD, ra lịch ôn (/jd/): dán, sửa, chép link, lưu. Mọi /api là giả. Không khẳng định số câu cụ thể (kho câu đổi mỗi ngày).
const WIDTHS = [[390, 844], [1243, 800], [1440, 900], [1920, 1080]] as const;
const SECRET = "Cong ty Bi Mat 7Q2";
const JD = `Java Backend Developer (Middle)
${SECRET}

Yêu cầu
- Từ 2 năm kinh nghiệm Java, nắm chắc OOP
- Thành thạo Spring Boot, JPA/Hibernate
- Viết SQL tốt trên PostgreSQL
- Đã dùng Redis và Kafka

Ưu tiên
- Biết Docker, Kubernetes

Quyền lợi
- Công ty trả phí khoá học AWS`;
const PLANS = { plans: [{ code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3, tier: "PRO", promo: null }], deals: [{ planCode: "PRO_3M", priceVnd: 59_000, endsAt: "2099-12-27T16:59:59Z" }] };
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

type Sent = { method: string; path: string; body: string };
async function open(page: Page, baseURL: string, path: string, { isMember = false, plan = null as object | null } = {}) {
  const sent: Sent[] = [];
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
    if (request.method() !== "GET") sent.push({ method: request.method(), path: api, body: request.postData() ?? "" });
    if (api === "/me") return isMember ? route.fulfill({ json: { id: 9, email: "member@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER" } }) : route.fulfill({ status: 401, json: {} });
    if (api === "/pro/plans") return route.fulfill({ json: PLANS });
    if (api === "/me/plan") {
      if (request.method() === "GET") return plan ? route.fulfill({ json: plan }) : route.fulfill({ status: 404, json: { code: "not_found" } });
      return route.fulfill({ json: { interviewDate: today(), startDate: today(), days: 1, today: 1, level: "middle", focusTopics: [], weakTopics: [], pro: false, total: 0, done: 0, plan: [] } });
    }
    return request.method() === "GET" ? route.fulfill({ status: 404, json: {} }) : route.fulfill({ status: 204 });
  });
  await page.goto(path);
  return sent;
}

const box = (page: Page) => page.getByLabel(/Dán tin tuyển dụng vào đây|Có JD của bạn/);
async function paste(page: Page, text: string) {
  // Sự kiện dán giả chỉ có tác dụng khi trang đã chạy (dán thật trước lúc đó: e2e/early-typing.e2e.ts).
  await waitUntilRunning(page, "#jd-text");
  await box(page).evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}
const total = async (page: Page) => Number(await page.locator(".jd-total .sr-only").textContent());

for (const [width, height] of WIDTHS) {
  test(`Given a guest at ${width}px, When a job ad is pasted, Then the plan shows at once, nothing overflows or jumps`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height });
    await open(page, baseURL!, "/jd/");
    await page.waitForLoadState("networkidle");
    await paste(page, JD);
    await expect(page.locator(".jd-total")).toContainText("câu nên ôn trong 7 ngày");
    await expect(page.getByRole("heading", { name: "Lịch từng ngày" })).toBeVisible();
    // Bắt buộc và ưu tiên tô khác nhau; phần quyền lợi không tính.
    await expect(page.locator('mark[data-strength="must"]', { hasText: "Redis" })).toBeVisible();
    await expect(page.locator('mark[data-strength="plus"]', { hasText: "Docker" })).toHaveCount(1);
    await expect(page.locator("mark", { hasText: "AWS" })).toHaveCount(0);
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}

for (const [width, height] of WIDTHS) {
  test(`Given a guest at ${width}px with no job ad, When they take the open ads, Then a plan for those skills opens at the top`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height });
    await open(page, baseURL!, "/jd/#tin-dang-mo");
    const section = page.getByRole("region", { name: /tin Java đang mở/ });
    await expect(section).toBeInViewport();
    // Số tin nào cũng in ra chữ, kể cả số 0.
    await expect(section.getByRole("listitem").filter({ hasText: "SQL, database" })).toContainText("Oracle");
    await expect(section.getByRole("listitem").last()).toContainText(/\d+ trên \d+ tin/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await waitUntilRunning(page, ".jd-open-cta");
    await section.getByRole("button", { name: /^Ra lịch ôn theo/ }).click();
    await expect(page).toHaveURL(/k=java_sql-oracle_/);
    await expect(page.locator(".jd-total")).toContainText("câu nên ôn trong 7 ngày");
    await expect(page.locator(".jd-total")).toBeInViewport();
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05);
  });
}

test("Given a pasted job ad, Then its text never leaves the browser", async ({ page, baseURL }) => {
  const leaks: string[] = [];
  page.on("request", (request) => {
    const all = `${decodeURIComponent(request.url())} ${request.postData() ?? ""}`;
    if (all.includes(SECRET)) leaks.push(request.url());
  });
  const sent = await open(page, baseURL!, "/jd/");
  await paste(page, JD);
  await expect(page.locator(".jd-total")).toContainText("câu nên ôn");
  await expect.poll(() => sent.filter((item) => item.path === "/funnel/guest").map((item) => item.body)).toEqual([JSON.stringify({ event: "jd_read", detail: "middle" })]);
  await page.getByRole("link", { name: "Lưu lịch này" }).click();
  await expect(page).toHaveURL(/\/signup\//);
  expect(leaks).toEqual([]);
});

test("Given a guest with a plan, Then saving goes through sign-up and comes back to the same plan; only today's questions are listed", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/jd/?k=java.spring-boot.redis&p=docker&l=senior&d=3");
  const href = await page.getByRole("link", { name: "Lưu lịch này" }).getAttribute("href");
  const next = new URL(new URL(href!, baseURL!).searchParams.get("next")!, baseURL!);
  expect(next.pathname).toBe("/jd/");
  expect(Object.fromEntries(next.searchParams)).toMatchObject({ k: "java_spring-boot_redis", p: "docker", l: "senior", save: "1" });
  await expect(page.locator(".jd-day")).toHaveCount(3);
  await expect(page.locator(".jd-day").first().getByRole("link").first()).toBeVisible();
  await expect(page.locator(".jd-day").nth(1).getByRole("link")).toHaveCount(0);
  await expect(page.getByText(/cần Pro \(3 tháng đang 59\.000đ tới hết 27\/12\)/)).toBeVisible();
});

test("Given the sign-up link brings a new member back, Then the plan is saved once without another click", async ({ page, baseURL }) => {
  const on = new Date(Date.now() + 7 * 3_600_000 + 4 * 86_400_000).toISOString().slice(0, 10);
  const sent = await open(page, baseURL!, `/jd/?k=java.sql&p=docker&l=middle&on=${on}&save=1`, { isMember: true });
  // Máy dev biên dịch /me/plan/ ở lần mở đầu, có khi quá 5 giây.
  await expect(page).toHaveURL(/\/me\/plan\/?$/, { timeout: 20_000 });
  const saves = sent.filter((item) => item.path === "/me/plan" && item.method === "PUT");
  expect(saves).toHaveLength(1);
  const body = JSON.parse(saves[0].body);
  expect(body).toMatchObject({ interviewDate: on, level: "middle" });
  expect(body.questions.length).toBeGreaterThan(20);
  expect(new Set(body.questions).size).toBe(body.questions.length);
});

test("Given a member with a running plan, When saving, Then the page asks before replacing it", async ({ page, baseURL }) => {
  const soon = new Date(Date.now() + 7 * 3_600_000 + 5 * 86_400_000).toISOString().slice(0, 10);
  const sent = await open(page, baseURL!, "/jd/?k=java.sql&l=middle&d=7", { isMember: true, plan: { interviewDate: soon, startDate: today(), days: 5, today: 1, level: "middle", focusTopics: [], weakTopics: [], pro: false, total: 20, done: 3, plan: [] } });
  const save = page.getByRole("button", { name: "Lưu lịch này" });
  await save.click();
  const dialog = page.getByRole("dialog", { name: "Thay lịch ôn đang có?" });
  await expect(dialog).toContainText("đã xong 3/20");
  await dialog.getByRole("button", { name: "Giữ lịch cũ" }).click();
  await expect(dialog).toBeHidden();
  expect(sent.filter((item) => item.method === "PUT")).toEqual([]);
  await save.click();
  await dialog.getByRole("button", { name: "Thay bằng lịch này" }).click();
  await expect.poll(() => sent.filter((item) => item.path === "/me/plan" && item.method === "PUT")).toHaveLength(1);
});

test("Given text with no backend skill, Then the page says so and keeps the text; another stack is named", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/jd/");
  await paste(page, "Tuyển nhân viên bán hàng, ca tối, có phụ cấp xăng xe.");
  await expect(page.locator("#jd-problem")).toContainText("Không thấy kỹ năng backend nào");
  await expect(box(page)).toHaveValue(/nhân viên bán hàng/);
  await box(page).fill("");
  await paste(page, "Yêu cầu\n- Thành thạo ReactJS");
  await expect(page.locator("#jd-problem")).toContainText("React");
});

test("Given a plan, When a skill is removed or a level changes, Then the address follows, so a reload shows the same plan", async ({ page, baseURL }) => {
  await open(page, baseURL!, "/jd/?k=java.redis&p=docker&l=middle&d=7", { isMember: true });
  await page.getByRole("button", { name: "Bỏ Docker" }).click();
  await expect(page).not.toHaveURL(/docker/);
  await page.getByRole("button", { name: "Đổi Redis, caching sang ưu tiên" }).click();
  await page.getByRole("button", { name: "Senior", exact: true }).click();
  await page.getByRole("button", { name: "3 ngày", exact: true }).click();
  await expect(page.locator(".jd-total")).toContainText("trong 3 ngày");
  const before = await total(page);
  await page.reload();
  await expect(page.locator(".jd-total")).toContainText("trong 3 ngày");
  expect(await total(page)).toBe(before);
  await expect(page.getByRole("button", { name: "Senior", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/câu trong lịch này cần Pro/)).toBeVisible();
  await expect(page.getByText(/Pro 3 tháng đang 59\.000đ tới hết 27\/12/)).toBeVisible();
});
