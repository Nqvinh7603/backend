import { expect, test, type Page, type Route } from "@playwright/test";

// Lỗi 14/12/2026 (chủ dự án, ảnh chụp hộp thoại thẻ ở Bảng của tôi): dòng code dài và URL trần tràn khỏi cột mô tả, chui xuống
// dưới cột "Thêm vào thẻ"; khối code thành từng sọc xám; bảng Markdown mất; bấm link trong mô tả thì thẻ nhảy sang chế độ sửa
// (mô tả bị bọc trong <button>). Kiểm ở 390, 768, 1243 và 1440, nền sáng và tối.
const LONG_URL = "https://steelreed.com/interview/kubernetes/readiness-liveness-startup-probe-khac-nhau-the-nao-va-khi-nao-pod-bi-go-khoi-service-endpoints/?ref=board-card-description";
const CODE_LINE = `kubectl rollout status deployment/orders --namespace production --timeout=120s && kubectl get pods -l app=orders -o wide`;
const DESCRIPTION = [
  "# Kế hoạch deploy",
  "Đoạn mở đầu có link [bài rolling update](https://steelreed.com/posts/chien-luoc-deploy-rolling-blue-green-canary/) và `inlineCodeRatDaiKhongCoKhoangTrangNaoCaDeKiemXuongDong_readinessProbe_httpGet_path_actuator_health_readiness`.",
  "## Việc cần làm",
  `- Đọc ${LONG_URL}`,
  "- Mục có danh sách con",
  "  - Con thứ nhất",
  `  - Con thứ hai ${LONG_URL}`,
  "    1. Cháu đánh số",
  "### Lệnh",
  "```bash",
  CODE_LINE,
  "echo done",
  "```",
  "| Môi trường | Lệnh kiểm | Ghi chú | Người trực | Kênh báo động |",
  "| :-- | :-- | :-- | :-- | --: |",
  "| production | `kubectl get pods -n production` | Chỉ chạy sau khi staging xanh 30 phút | Nguyễn Văn A | #oncall-backend |",
  "| staging | [dashboard](https://steelreed.com/architecture/k8s-rolling-update/) | Tự do | Trần Thị B | #staging |",
].join("\n");

const NOW = "2026-12-14T08:00:00Z";
const board = { id: 7, title: "Học Kubernetes", color: "navy", starred: false, archived: false, lastOpenedAt: NOW, createdAt: NOW, cardCount: 1, doneCount: 0, nextDue: null, overdueCount: 0 };
const summary = { id: 71, listId: 70, title: "Deploy bản 1.5", cover: null, startDate: null, dueDate: null, done: false, archived: false, hasDescription: true, checkDone: 0, checkTotal: 0, comments: 1, labelIds: [], createdAt: NOW };
const detail = {
  id: 71, boardId: 7, listId: 70, listTitle: "Đang làm", title: "Deploy bản 1.5", description: DESCRIPTION, cover: null, startDate: null, dueDate: null, done: false, archived: false, labelIds: [],
  checklists: [], comments: [{ id: 1, body: `Ghi chú có link dài ${LONG_URL}`, createdAt: NOW, updatedAt: NOW }], activity: [], createdAt: NOW, updatedAt: NOW,
};

async function open(page: Page, baseURL: string, width: number, theme: "light" | "dark") {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
  await page.context().addCookies([{ name: "SESSION", value: "valid-owner-e2e", url: baseURL }]);
  const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/**", async (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    if (p === "/me") return json(route, { id: 1, email: "owner@example.com", name: "Chủ site", role: { key: "OWNER", name: "Owner", rank: 100 }, permissions: [], tier: "PRO", features: {} });
    if (p === "/me/boards") return json(route, [board]);
    if (p === "/me/boards/7") return json(route, { board, lists: [{ id: 70, title: "Đang làm", archived: false }], cards: [summary], labels: [] });
    if (p === "/me/boards/7/cards/71") return json(route, detail);
    return json(route, []);
  });
  // Link trong mô tả mở tab mới: trả trang rỗng, không ra mạng thật.
  await page.context().route("https://steelreed.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>ok</title>" }));
  await page.goto("/me/boards/7/?card=71");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Kế hoạch deploy" })).toBeVisible();
  return dialog;
}

for (const theme of ["light", "dark"] as const)
  for (const width of [390, 768, 1243, 1440])
    test(`Given a long description at ${width} wide (${theme}), Then nothing leaves the description column and code and tables scroll in their own box`, async ({ page, baseURL }, testInfo) => {
      const dialog = await open(page, baseURL!, width, theme);
      await page.screenshot({ path: testInfo.outputPath(`card-${width}-${theme}.png`) });

      const report = await dialog.evaluate((root) => {
        const prose = root.querySelector("h4")!.parentElement!;
        const column = prose.getBoundingClientRect();
        const aside = root.querySelector("aside")!.getBoundingClientRect();
        const box = root.getBoundingClientRect();
        const escaped = [...root.querySelectorAll("p, li, a, h4, h5, h6, pre, :not(pre) > code, div:has(> table), textarea, form")]
          .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5); })
          .map((el) => `${el.tagName}:${el.textContent?.slice(0, 30)}`);
        const outOfProse = [...prose.querySelectorAll("p, li, a, h4, h5, h6, pre, :not(pre) > code, div:has(> table)")]
          .filter((el) => el.getBoundingClientRect().right > column.right + 0.5)
          .map((el) => `${el.tagName}:${el.textContent?.slice(0, 30)}`);
        const pre = prose.querySelector("pre")!;
        const table = prose.querySelector("table")!.parentElement!;
        const style = (el: Element) => getComputedStyle(el);
        return {
          pageScroll: document.documentElement.scrollWidth - window.innerWidth,
          dialogScroll: root.scrollWidth - root.clientWidth,
          sideBySide: aside.left >= column.right - 0.5,
          stacked: aside.top >= column.bottom - 0.5,
          escaped,
          outOfProse,
          preScrolls: pre.scrollWidth > pre.clientWidth,
          preOverflow: style(pre).overflowX,
          preBackground: style(pre).backgroundColor,
          preBorder: style(pre).borderTopWidth,
          innerCodeBackground: style(pre.querySelector("code")!).backgroundColor,
          inlineCodeBackground: style(prose.querySelector("p code")!).backgroundColor,
          tableOverflow: style(table).overflowX,
          tableFits: table.getBoundingClientRect().right <= column.right + 0.5,
          selectable: style(prose).userSelect,
          nested: prose.querySelectorAll("ul ul ol li").length,
          invalid: prose.closest("button") !== null,
        };
      });
      expect(report.pageScroll, "no horizontal page scroll").toBeLessThanOrEqual(0);
      expect(report.dialogScroll, "no horizontal dialog scroll").toBeLessThanOrEqual(0);
      expect(report.escaped, "inside the dialog").toEqual([]);
      expect(report.outOfProse, "inside the description column").toEqual([]);
      // Từ sm (640px) cột "Thêm vào thẻ" nằm bên phải; hẹp hơn thì nằm dưới. Cả hai kiểu: mô tả không chui xuống dưới nó.
      expect(width >= 640 ? report.sideBySide : report.stacked, "description never under the sidebar").toBe(true);
      expect(report.preScrolls).toBe(true);
      expect(report.preOverflow).toBe("auto");
      expect(report.preBorder).toBe("1px");
      expect(report.innerCodeBackground, "one block, no per-line stripes").toBe("rgba(0, 0, 0, 0)");
      expect(report.inlineCodeBackground).toBe(report.preBackground);
      expect(report.tableOverflow).toBe("auto");
      expect(report.tableFits).toBe(true);
      expect(report.selectable).not.toBe("none");
      expect(report.nested).toBe(1);
      expect(report.invalid, "description is not inside a <button>").toBe(false);
    });

test("Given the read-only description, When clicking a link, a code block or a table, Then it does not enter edit mode; plain text and the edit button still do", async ({ page, baseURL }) => {
  const dialog = await open(page, baseURL!, 1243, "light");
  const editor = dialog.getByRole("textbox", { name: "Mô tả" });

  const popup = page.waitForEvent("popup");
  await dialog.getByRole("link", { name: "bài rolling update" }).click();
  expect((await popup).url()).toBe("https://steelreed.com/posts/chien-luoc-deploy-rolling-blue-green-canary/");
  await expect(editor).toHaveCount(0);

  await dialog.locator("pre").click();
  await dialog.getByRole("cell", { name: "Trần Thị B" }).click();
  await expect(editor).toHaveCount(0);

  // Bôi đen chữ thường (kéo chuột) cũng không vào sửa.
  const heading = (await dialog.getByRole("heading", { name: "Việc cần làm" }).boundingBox())!;
  await page.mouse.move(heading.x + 2, heading.y + heading.height / 2);
  await page.mouse.down();
  await page.mouse.move(heading.x + heading.width - 2, heading.y + heading.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(editor).toHaveCount(0);
  await page.evaluate(() => window.getSelection()?.removeAllRanges());

  await dialog.getByText("Mục có danh sách con").click();
  await expect(editor).toBeVisible();
  // Esc trong ô mô tả chỉ huỷ sửa, không đóng thẻ.
  await editor.press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: "Kế hoạch deploy" })).toBeVisible();

  await dialog.getByRole("button", { name: "Sửa", exact: true }).first().click();
  await expect(editor).toBeFocused();
});
