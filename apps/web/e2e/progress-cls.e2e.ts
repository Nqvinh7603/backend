import { expect, test } from "@playwright/test";

// Layout shift ở trang Tiến độ (/me): số liệu đọc từ máy rồi mới tới /api, mỗi request chậm 400 ms như mạng thật.
// Ba kiểu người: chưa học gì, đã học (kho trên máy có số), và máy mới (số liệu chỉ có trên server).
const BUDGET = 0.05;
const DAY = 86_400_000;
const START = Date.parse("2026-12-01T09:00:00+07:00");
const STUDIED = {
  version: 1,
  nodes: {},
  reading: { "spring-boot-transactional": { percent: 40, at: START } },
  cards: Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`q:cau-${index}`, { box: 2, due: START + DAY, at: START }])),
  days: { "2026-12-01": { cards: 12, topics: 1, code: 0 } },
};

const MEMBERS = [
  { name: "chưa học", local: null, remote: null },
  { name: "đã học", local: STUDIED, remote: STUDIED },
  { name: "máy mới", local: null, remote: STUDIED },
];

type Shift = { value: number; sources: string[] };

for (const [width, height] of [[390, 844], [1243, 800], [1440, 900], [1920, 1080]] as const) {
  for (const member of MEMBERS) {
    test(`Tiến độ, ${member.name}, ${width}px: CLS < ${BUDGET}`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height });
      await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL! }]);
      await page.addInitScript((local) => {
        localStorage.setItem("sr-banner-audience", "FREE");
        if (local) localStorage.setItem("vinhnq-progress", JSON.stringify(local));
        const shifts: Shift[] = [];
        (window as unknown as { __shifts: Shift[] }).__shifts = shifts;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean; sources: { node?: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[] })[]) {
            if (entry.hadRecentInput) continue;
            shifts.push({ value: entry.value, sources: entry.sources.map(({ node, previousRect, currentRect }) => `${node instanceof Element ? `${node.tagName}.${node.className.toString().slice(0, 50)} ${(node.textContent ?? "").slice(0, 30)}` : node?.nodeName} ${JSON.stringify([previousRect.y, currentRect.y, previousRect.height, currentRect.height].map(Math.round))}`) });
          }
        }).observe({ type: "layout-shift", buffered: true });
      }, member.local);
      await page.route("**/api/**", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 400));
        const path = new URL(route.request().url()).pathname;
        if (path === "/api/welcome") return route.fulfill({ json: { level: "junior", goal: "two_weeks" } });
        if (path === "/api/progress") return route.request().method() === "GET" ? route.fulfill({ json: { data: member.remote, version: member.remote ? 1 : 0 } }) : route.fulfill({ json: { version: 2 } });
        await route.continue();
      });
      await page.goto("/me/");
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1_500);
      const shifts = await page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts);
      const total = shifts.reduce((sum, shift) => sum + shift.value, 0);
      console.log(`${width} ${member.name}: ${total.toFixed(3)}`);
      expect(total, JSON.stringify(shifts, null, 1)).toBeLessThan(BUDGET);
    });
  }
}
