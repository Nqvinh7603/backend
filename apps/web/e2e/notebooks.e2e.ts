import { expect, test, webkit, type Page } from "@playwright/test";

// Mọi trang của bảy cuốn sổ tay (bản đầy đủ và bản xem thử): không trang nào kéo ngang, không chữ nào tràn khỏi khối, không từ nào bị
// bẻ đôi giữa dòng. Hình vẽ dựng từ chữ nên chỉ cần một nhãn dài là vỡ khung. SHOTS=<thư mục> thì chụp ảnh. NB_WEBKIT=1 chạy thêm Safari.
const SHOTS = process.env.SHOTS;
const BOOKS = ["java-core", "java-concurrency", "database", "spring", "system-design", "docker-devops", "automation-testing"];
const VIEWS = [
  { width: 390, theme: "light" },
  { width: 1243, theme: "dark" },
  { width: 1920, theme: "light" },
] as const;

async function openBook(page: Page, baseURL: string, path: string, session?: string) {
  if (session) await page.context().addCookies([{ name: "SESSION", value: session, url: baseURL }]);
  const response = await page.goto(baseURL + path);
  expect(response?.status(), path).toBe(200);
  await expect(page.locator("[data-nb-sheet]").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const problems = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) found.push(`trang rộng ${root.scrollWidth}/${root.clientWidth}`);
    for (const sheet of document.querySelectorAll<HTMLElement>("[data-nb-sheet]")) {
      const name = sheet.dataset.nbSheet;
      const edge = sheet.getBoundingClientRect();
      const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const parent = node.parentElement!;
        if (!node.data.trim() || !parent.checkVisibility() || parent.closest("[aria-hidden=true], .sr-only, svg")) continue;
        // Khối gần nhất có nền hoặc viền là khung nhìn thấy được của chữ.
        const frame = parent.closest("td, th, li, code, p, h2, h3, div")!.getBoundingClientRect();
        for (const { 0: word, index } of node.data.matchAll(/[\p{L}\p{N}]{2,18}/gu)) {
          range.setStart(node, index);
          range.setEnd(node, index + word.length);
          const boxes = [...range.getClientRects()].filter(({ width }) => width > 0.5);
          if (boxes.some(({ left, right }) => right > edge.right + 1 || left < edge.left - 1 || right > frame.right + 2)) found.push(`${name}: tràn "${word}" trong "${node.data.trim().slice(0, 40)}"`);
          const rows = new Set(boxes.map(({ top }) => Math.round(top)));
          if (rows.size > 1) found.push(`${name}: bẻ từ "${word}" trong "${node.data.trim().slice(0, 40)}"`);
        }
      }
    }
    return [...new Set(found)];
  });

for (const book of BOOKS)
  for (const { width, theme } of VIEWS)
    test(`${book} ở ${width} (${theme}): chữ nằm gọn trong khối`, async ({ page, baseURL }) => {
      test.setTimeout(90_000); // cuốn DevOps có 15 trang, hai ngôn ngữ
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      const found: string[] = [];
      for (const lang of ["", "/en"]) {
        await openBook(page, baseURL!, `${lang}/notebooks/${book}/`, "valid-owner-1");
        expect(await page.locator("[data-nb-sheet]").count(), "bản đầy đủ có mọi trang").toBeGreaterThan(4);
        found.push(...(await problems(page)).map((line) => `${lang || "/vi"} ${line}`));
        if (SHOTS)
          for (const sheet of await page.locator("[data-nb-sheet]").all())
            await sheet.screenshot({ path: `${SHOTS}/nb-${book}-${await sheet.getAttribute("data-nb-sheet")}-${width}${lang.replace("/", "-")}.jpg`, type: "jpeg", quality: 70 });
      }
      expect(found).toEqual([]);
    });

test("khách xem thử: đọc được khối đầu, không kéo ngang ở điện thoại", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const book of BOOKS) {
    await openBook(page, baseURL!, `/notebooks/${book}/`);
    expect(await problems(page), book).toEqual([]);
    await expect(page.getByRole("link", { name: "Về bản đầy đủ" }), "link soát bài của quản trị").toHaveCount(0);
  }
});

test("Safari: bảy cuốn không tràn, không bẻ từ", async ({ baseURL }) => {
  test.skip(!process.env.NB_WEBKIT, "chỉ chạy khi máy có WebKit");
  test.setTimeout(120_000);
  const browser = await webkit.launch();
  const found: string[] = [];
  for (const width of [390, 1243]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    for (const book of BOOKS) {
      await openBook(page, baseURL!, `/notebooks/${book}/`, "valid-owner-1");
      found.push(...(await problems(page)).map((line) => `${book} ${width} ${line}`));
    }
    await page.close();
  }
  await browser.close();
  expect(found).toEqual([]);
});
