import { expect, test, type Page } from "@playwright/test";

// Layout shift trên Hôm nay của thành viên (CLS đo được ~0.069 trên prod): mọi thứ hiện sau /api/me, /api/menu hay một
// fetch phải có chỗ dành sẵn. API thật là API giả (scripts/mock-session-api.mjs qua rewrite /api); mỗi request /api chậm
// 400 ms như mạng thật, để HTML từ server được vẽ trước rồi mới tới dữ liệu phía trình duyệt.
const BUDGET = 0.02;
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1243, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

type Shift = { value: number; sources: string[] };

async function measure(page: Page, baseURL: string, signedIn: boolean) {
  if (signedIn) {
    await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
    // Thành viên quay lại, còn ít tiến độ (thẻ "Hôm nay của bạn" hiện, vì kho tiến độ trống): lần trước trang đã ghi đối tượng
    // banner (features/banner) và cờ thẻ đó (today-plan-model.ts); head script đọc cả hai trước khi vẽ.
    await page.addInitScript(() => {
      localStorage.setItem("sr-banner-audience", "FREE");
      localStorage.setItem("sr-today-plan", "1");
    });
  }
  await page.route("**/api/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const path = new URL(route.request().url()).pathname;
    // Thử thách hôm nay có dữ liệu như prod (API giả ở server không có): thẻ tải xong phải giữ đúng chiều cao lúc đang tải.
    if (path === "/api/challenge/today") return route.fulfill({ json: { day: "2026-12-13", kind: "quiz", item: "jvm/gc-basics", titleVi: "GC trong JVM dọn những vùng nhớ nào?", titleEn: "Which memory areas does the JVM GC clean?", easy: false, tomorrowKind: "code", endsAt: "2026-12-13T17:00:00Z" } });
    if (path === "/api/challenge/me") return route.fulfill({ json: { day: "2026-12-13", done: false, correct: false, firstCorrect: false, streak: 3, week: { rank: 12, score: 40, days: 3, listed: true } } });
    await route.continue();
  });
  await page.addInitScript(() => {
    const shifts: Shift[] = [];
    (window as unknown as { __shifts: Shift[] }).__shifts = shifts;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean; sources: { node?: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[] })[]) {
        if (entry.hadRecentInput) continue;
        shifts.push({ value: entry.value, sources: entry.sources.map((source) => (source.node instanceof Element ? `${source.node.tagName}.${source.node.className.toString().slice(0, 60)} ${(source.node.textContent ?? "").slice(0, 40)} ${JSON.stringify([source.previousRect.y, source.currentRect.y, source.previousRect.height, source.currentRect.height].map(Math.round))}` : String(source.node?.nodeName))) });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1_500);
  const shifts = await page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts);
  return { total: shifts.reduce((sum, shift) => sum + shift.value, 0), shifts };
}

for (const viewport of VIEWPORTS) {
  for (const signedIn of [true, false]) {
    test(`Hôm nay ${signedIn ? "thành viên" : "khách"} ${viewport.width}px: CLS < ${BUDGET}`, async ({ page, baseURL }) => {
      await page.setViewportSize(viewport);
      const { total, shifts } = await measure(page, baseURL!, signedIn);
      expect(total, JSON.stringify(shifts, null, 1)).toBeLessThan(BUDGET);
    });
  }
}
