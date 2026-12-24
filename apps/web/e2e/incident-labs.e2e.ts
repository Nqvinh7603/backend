import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

// Sự cố production với API giả: chủ site (phiên valid-owner-…, có cờ incidentLabs) nhận alert, xem metrics/log/code,
// kiểm chứng (lần đầu trượt, lần sau qua), trả lời nguyên nhân gốc rồi đóng sự cố. Dữ liệu đọc thẳng từ lab của API.
// SHOTS=<thư mục> thì chụp thêm ảnh ở 1600, 1920 (sidebar thu gọn) và 390.
const LABS = path.join(__dirname, "../../api/src/main/resources/incident-labs");
const SLUG = "checkout-pool-exhaustion";
const SHOTS = process.env.SHOTS;
const dir = path.join(LABS, SLUG);
const read = (file: string) => fs.readFileSync(path.join(dir, file), "utf8");
const lab = JSON.parse(read("lab.json"));
const slugs = fs.readdirSync(LABS).filter((name) => fs.existsSync(path.join(LABS, name, "lab.json")));

async function mock(page: Page, baseURL: string) {
  const startedAt = new Date(Date.now() - 4 * 60_000).toISOString();
  const state = { started: false, verifications: 0, polls: 0, answered: null as string | null, hints: 0, fixed: false, resolved: false };
  await page.context().addCookies([{ name: "SESSION", value: "valid-owner-e2e", url: baseURL }]);
  const json = (route: Route, body: unknown, code = 200) => route.fulfill({ status: code, contentType: "application/json", body: JSON.stringify(body) });
  const attempt = () => ({
    id: "att-1", slug: SLUG, status: state.resolved ? "RESOLVED" : "ACTIVE", startedAt, now: new Date().toISOString(),
    fixedAt: state.fixed ? new Date().toISOString() : null, finishedAt: state.resolved ? new Date().toISOString() : null,
    hintsUsed: state.hints, hints: lab.hints.slice(0, state.hints),
    rootCause: state.answered ? { chosen: state.answered, correct: state.answered === lab.rootCause.correct, correctOption: lab.rootCause.correct, explanation: lab.rootCause.explanation, wrong: Object.fromEntries(lab.rootCause.options.filter((o: { wrong?: unknown }) => o.wrong).map((o: { id: string; wrong: unknown }) => [o.id, o.wrong])) } : null,
    verifyRuns: state.verifications, score: state.resolved ? 97 : null,
  });
  const verification = (passing: boolean) => ({
    id: `run-${state.verifications}`, status: "DONE", position: 0, error: null, attempt: attempt(),
    result: { compiled: true, diagnostics: [], compileOutput: "", fixed: passing, checks: lab.checks.map((c: { id: string }, i: number) => ({ id: c.id, passed: passing || i === 0, timeMs: 640, output: "", detail: passing || i === 0 ? "ok" : "20/60 succeeded, 40 × 503 (pool timeouts: 40), p99 1224 ms, max connection hold 617 ms" })) },
  });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(/^\/api/, "");
    const method = route.request().method();
    if (p === "/me") return json(route, { id: 1, email: "owner@example.com", name: "Chủ site", role: { key: "OWNER", name: "Owner", rank: 100 }, permissions: [], tier: "PRO", features: { reviewPr: true, incidentLabs: true } });
    if (p === "/incident-labs")
      return json(route, { items: slugs.map((slug, i) => { const l = JSON.parse(fs.readFileSync(path.join(LABS, slug, "lab.json"), "utf8")); return { slug, order: l.order ?? i, level: l.level, minutes: l.minutes, service: l.service, title: l.title, summary: l.summary, severity: l.alert.severity, alert: l.alert.title, attempts: slug === SLUG ? 1 : 0, best: null, active: slug === SLUG, lastAt: null }; }).sort((a, b) => a.order - b.order) });
    if (p === `/incident-labs/${SLUG}`)
      return json(route, { slug: SLUG, order: lab.order, level: lab.level, minutes: lab.minutes, service: lab.service, title: lab.title, summary: lab.summary, alert: lab.alert, files: lab.files.map((f: { path: string; editable: boolean }) => ({ ...f, content: read(`code/${f.path}`) })), checks: lab.checks, hintsTotal: 3, rootCause: { question: lab.rootCause.question, options: lab.rootCause.options }, attempt: state.started ? attempt() : null });
    if (p === `/incident-labs/${SLUG}/telemetry`) return json(route, { metrics: JSON.parse(read("metrics.json")), logs: JSON.parse(read("logs.json")) });
    if (p === `/incident-labs/${SLUG}/attempts` && method === "POST") { state.started = true; return json(route, attempt()); }
    if (p === "/incident-labs/attempts/att-1/hints") { state.hints++; return json(route, attempt()); }
    if (p === "/incident-labs/attempts/att-1/root-cause") { state.answered = route.request().postDataJSON().option; return json(route, attempt()); }
    if (p === "/incident-labs/attempts/att-1/verifications" && method === "POST") {
      state.verifications++;
      return json(route, { id: `run-${state.verifications}`, status: "QUEUED", position: 0, error: null, result: null, attempt: attempt() });
    }
    if (p.startsWith("/incident-labs/attempts/att-1/verifications/")) {
      const passing = state.verifications > 1;
      if (passing) state.fixed = true;
      return json(route, verification(passing));
    }
    if (p === "/incident-labs/attempts/att-1/resolve" || p === "/incident-labs/attempts/att-1/result") {
      state.resolved = true;
      return json(route, { attempt: attempt(), score: { total: 97, rootCause: 30, fix: 40, time: 20, hints: 7 }, postmortem: { vi: read("postmortem.vi.md"), en: read("postmortem.en.md") }, solution: [{ path: lab.files[0].path, editable: true, content: read(`solution/${lab.files[0].path}`) }], related: lab.related });
    }
    return json(route, {});
  });
  return state;
}

async function shoot(page: Page, name: string, width: number, collapsed = false) {
  if (!SHOTS) return;
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
  await page.evaluate((value) => localStorage.setItem("sidebar", value), collapsed ? "collapsed" : "open");
  await page.reload();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, `${name}-${width}${collapsed ? "-collapsed" : ""}.png`), fullPage: true });
}

test("Given the owner, When opening the list, Then every lab shows with its severity and the one in progress", async ({ page, baseURL }) => {
  await mock(page, baseURL!);
  await page.goto("/incident-labs/");
  // Từ 11/12/2026 danh sách nằm ở tab Sự cố production của Bài tập; URL cũ chuyển tới đó.
  await expect(page).toHaveURL(/\/project\/\?tab=incident-labs$/);
  const list = page.getByRole("region", { name: "Sự cố production" });
  await expect(list.getByRole("list", { name: "Các sự cố" }).getByRole("listitem")).toHaveCount(slugs.length);
  for (const slug of slugs) {
    const item = JSON.parse(fs.readFileSync(path.join(LABS, slug, "lab.json"), "utf8"));
    const row = list.getByRole("link").filter({ hasText: item.title.vi });
    await expect(row).toContainText(item.alert.severity);
    await expect(row).toContainText(slug === SLUG ? "Đang xử lý" : "Chưa trực");
  }
  await shoot(page, "incident-list", 1600);
  await shoot(page, "incident-list", 390);
});

test("Given the owner on call, When diagnosing, fixing, verifying and answering, Then the incident closes with a score and the postmortem", async ({ page, baseURL }) => {
  const state = await mock(page, baseURL!);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`/incident-labs/${SLUG}/`);
  await expect(page.getByText(lab.alert.title.vi)).toBeVisible();
  await page.getByRole("button", { name: "Nhận alert và bắt đầu" }).click();
  await expect(page.getByRole("tab", { name: "Metrics" })).toBeVisible();
  await expect(page.locator("svg").first()).toBeVisible();
  await shoot(page, "incident-metrics", 1600);
  await shoot(page, "incident-metrics", 1920, true);
  await shoot(page, "incident-metrics", 390);
  await page.setViewportSize({ width: 1600, height: 1000 });

  await page.getByRole("tab", { name: "Log" }).click();
  await page.getByPlaceholder("Tìm message, trace id, stack…").fill("Connection is not available");
  await expect(page.getByText(/dòng$/).first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "incident-logs-1600.png"), fullPage: true });

  await page.getByRole("tab", { name: "Code" }).click();
  await expect(page.getByText("CheckoutService.java").first()).toBeVisible();
  await expect(page.locator(".cm-content").first()).toContainText("public class CheckoutService");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "incident-code-1600.png"), fullPage: true });

  await page.getByRole("button", { name: "Chạy kiểm chứng" }).first().click();
  await expect(page.getByText("max connection hold 617 ms").first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "incident-verify-fail-1600.png"), fullPage: true });

  await page.getByRole("radio", { name: lab.rootCause.options.find((o: { id: string }) => o.id === lab.rootCause.correct).text.vi }).check();
  await page.getByRole("button", { name: "Chốt câu trả lời" }).click();
  // Trả lời xong: mỗi lựa chọn sai có lý do ngay dưới nó.
  await expect(page.locator("[data-option-reason]")).toHaveCount(lab.rootCause.options.length - 1);
  if (SHOTS)
    for (const [width, scheme] of [[1600, "light"], [1243, "light"], [390, "light"], [390, "dark"], [1440, "dark"]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((isDark) => document.documentElement.classList.toggle("dark", isDark), scheme === "dark");
      const panel = page.locator("section", { has: page.locator("[data-option-reason]") }).last();
      await panel.scrollIntoViewIfNeeded();
      await panel.screenshot({ path: path.join(SHOTS, `incident-root-cause-${width}-${scheme}.png`) });
    }
  if (SHOTS) await page.setViewportSize({ width: 1600, height: 1000 });
  if (SHOTS) await page.evaluate(() => document.documentElement.classList.remove("dark"));
  await expect(page.getByText("Chính xác").first()).toBeVisible();

  await page.getByRole("button", { name: "Chạy kiểm chứng" }).first().click();
  await expect(page.getByText("Đã sửa: mọi bài kiểm chứng đều qua.").first()).toBeVisible();
  expect(state.verifications).toBe(2);
  await page.getByRole("button", { name: "Đóng sự cố" }).first().click();
  await expect(page.getByText("97/100").first()).toBeAttached();
  await expect(page.getByRole("heading", { name: "Postmortem" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nguyên nhân gốc" }).first()).toBeVisible();
  if (SHOTS) {
    await page.screenshot({ path: path.join(SHOTS, "incident-result-1600.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SHOTS, "incident-result-390.png"), fullPage: true });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1600);
});
