import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { applyViewAs } from "@/features/access/view-as";
import { normalizeGatePath } from "@/features/access/gate";
import { FREE_BLOCKS, isWritten, localNotebook, NOTEBOOKS } from "./catalog";
import { hasNotebook, isNotebookExportPath, isNotebookPath, notebookAccess, notebookBookTarget, notebookExportAccess } from "./gate";
import { NotebookSheet } from "./notebook-sheet";
import { notebookStrings } from "./strings";
import type { NotebookBlock, T, WrittenPage } from "./types";

// Nội dung khoá không bao giờ rời server (chủ dự án 09/12/2026): bản xem trước được cắt ở dữ liệu (localNotebook preview), nên
// HTML và RSC của trang xem trước không thể chứa chữ của khối khoá. Test dựng đúng component của trang ra HTML rồi tìm chữ.
const owner = {
  state: "valid" as const,
  tier: "PRO" as const,
  bypass: true,
  notebook: true,
};
const strings = (value: T | undefined, locale: "vi" | "en"): string[] => (value === undefined ? [] : [typeof value === "string" ? value : value[locale]]);

function secretTexts(block: NotebookBlock, locale: "vi" | "en"): string[] {
  const art = block.art;
  const fromArt =
    art?.kind === "table"
      ? art.rows.flat().flatMap((cell) => strings(cell, locale))
      : art?.kind === "code"
        ? art.lines.flatMap((line) => [line.code, ...strings(line.note, locale)])
        : art?.kind === "flow"
          ? art.steps.flatMap((step) => strings(step, locale))
          : (art?.items.flatMap((item) => [...strings(item.label, locale), ...strings(item.note, locale)]) ?? []);
  // Chữ ngắn (một từ như "O(1)", "true") có thể trùng chữ ở chỗ khác: chỉ dò chữ đủ dài để là nội dung riêng của khối.
  return [...strings(block.key, locale), ...block.points.flatMap((point) => strings(point, locale)), ...strings(block.hook, locale), ...fromArt]
    .map((text) => text.replace(/`/g, ""))
    .filter((text) => text.length >= 24);
}

describe.each(
  NOTEBOOKS.filter((notebook) => notebook.pages.some(isWritten)).flatMap((notebook) => (["vi", "en"] as const).map((locale) => [notebook.id, locale, notebook] as const)),
)("preview of %s (%s)", (_id, locale, notebook) => {
  const preview = localNotebook(notebook, locale, { preview: true });
  const text = notebookStrings(locale);
  const html = preview.pages
    .filter((page) => !page.soon)
    .map((page) =>
      renderToStaticMarkup(
        NotebookSheet({
          bookId: preview.id,
          bookTitle: preview.title,
          page,
          pageCount: preview.pages.length,
          text,
        }),
      ),
    )
    .join("\n");
  const serialized = JSON.stringify(preview);
  const written = notebook.pages.filter(isWritten) as WrittenPage[];

  it("Given a non-buyer, Then only the first written page's first 3 blocks are open and every other block is a bare heading", () => {
    const open = preview.pages.flatMap((page) => page.blocks.filter((block) => !block.locked).map((block) => `${page.id}/${block.id}`));
    expect(open).toEqual(written[0].blocks.slice(0, FREE_BLOCKS).map((block) => `${written[0].id}/${block.id}`));
    for (const block of preview.pages.flatMap((page) => page.blocks).filter((item) => item.locked)) expect(Object.keys(block).sort()).toEqual(["id", "locked", "number", "title"]);
  });

  it("Given locked blocks, Then none of their content is in the page data or the rendered HTML; footers of locked pages are gone", () => {
    const locked = written.flatMap((page, pageIndex) => page.blocks.filter((_, index) => pageIndex > 0 || index >= FREE_BLOCKS));
    expect(locked.length).toBeGreaterThan(0);
    // Tên khối vẫn hiện ở bản xem trước, nên chữ đã có trong tên khối (như "BeanFactoryPostProcessor") không phải nội dung khoá.
    const titles = locked.flatMap((block) => strings(block.title, locale));
    for (const secret of locked.flatMap((block) => secretTexts(block, locale)).filter((item) => !titles.some((title) => title.includes(item)))) {
      expect(serialized.includes(secret), `data leaks: ${secret}`).toBe(false);
      expect(
        html.includes(secret.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;")),
        `html leaks: ${secret}`,
      ).toBe(false);
    }
    for (const page of preview.pages) {
      expect(page.questions).toEqual([]);
      expect(page.recall).toEqual([]);
    }
    // Tiêu đề khối khoá vẫn hiện (người đọc biết sẽ mở được gì).
    expect(html).toContain(
      preview.pages
        .find((page) => !page.soon)!
        .blocks.at(-1)!
        .title.replace(/&/g, "&amp;"),
    );
  });

  it("Given a buyer, Then the full version has every block and footer", () => {
    const full = localNotebook(notebook, locale);
    expect(full.pages.flatMap((page) => page.blocks).every((block) => !block.locked)).toBe(true);
    expect(full.pages.filter((page) => !page.soon).every((page) => page.recall.length > 0)).toBe(true);
  });
});

describe("notebook gate", () => {
  it("matches every URL form of the feature, nothing else", () => {
    for (const raw of ["/notebooks/", "/en/notebooks/", "/notebooks/java-core/", "/vi/NOTEBOOKS/spring/preview/", "/notebooks.rsc", "/en/notebooks/database/index.rsc"])
      expect(isNotebookPath(normalizeGatePath(raw)), raw).toBe(true);
    for (const raw of ["/notebook/", "/notebooksx/", "/interview/notebooks/", "/"]) expect(isNotebookPath(normalizeGatePath(raw)), raw).toBe(false);
  });

  it("Given notebooks launched for everyone, When a guest (or an expired session) opens /notebooks, Then the catalog and preview are served without sign-in", () => {
    expect(notebookAccess(null, "everyone")).toBe("open");
    expect(notebookAccess({ state: "invalid" }, "everyone")).toBe("open");
    expect(notebookAccess(applyViewAs(owner, "guest"), "everyone")).toBe("open");
  });

  it("Given notebooks launched for members only, When a guest opens /notebooks, Then they are sent to sign in", () => {
    expect(notebookAccess(null, "members")).toBe("sign_in");
    expect(notebookAccess({ state: "invalid" }, "members")).toBe("sign_in");
  });

  it("Given notebooks not launched, When a guest opens /notebooks, Then 404; When the launch state is unknown, Then 503", () => {
    expect(notebookAccess(null, "closed")).toBe("not_found");
    expect(notebookAccess(null, null)).toBe("unavailable");
  });

  it("Given notebooks launched, When a member with the flag, a member without it, or the owner viewing as a member opens it, Then the session's own flag decides (view-as follows the launch)", () => {
    expect(notebookAccess({ state: "valid", tier: "MEMBER", bypass: false, notebook: true }, "closed")).toBe("open");
    expect(notebookAccess({ state: "valid", tier: "MEMBER", bypass: false }, "everyone")).toBe("not_found");
    expect(notebookAccess(applyViewAs(owner, "member"), "everyone")).toBe("open");
    expect(notebookAccess(applyViewAs(owner, "member"), "closed")).toBe("not_found");
  });

  it("Given the export tool (full text of every page), When anyone but a real admin with the flag opens it, Then 404 even after launch", () => {
    expect(isNotebookExportPath(normalizeGatePath("/en/notebooks/export/"))).toBe(true);
    expect(isNotebookExportPath(normalizeGatePath("/notebooks/java-core/"))).toBe(false);
    expect(notebookExportAccess(owner)).toBe("open");
    expect(notebookExportAccess(null)).toBe("not_found");
    expect(notebookExportAccess({ state: "invalid" })).toBe("not_found");
    expect(notebookExportAccess({ state: "valid", tier: "PRO", bypass: false, notebook: true })).toBe("not_found");
    for (const role of ["guest", "member", "pro"]) expect(notebookExportAccess(applyViewAs(owner, role)), role).toBe("not_found");
    expect(notebookExportAccess({ state: "unavailable" })).toBe("unavailable");
  });

  it("Given the owner, Then /notebooks opens; guests, members, Pro, admins and the owner viewing as a role get 404", () => {
    expect(notebookAccess(owner)).toBe("open");
    expect(notebookAccess(null)).toBe("not_found");
    expect(notebookAccess({ state: "valid", tier: "PRO", bypass: false })).toBe("not_found");
    expect(notebookAccess({ state: "valid", tier: "PRO", bypass: true })).toBe("not_found");
    for (const role of ["guest", "member", "pro"]) expect(notebookAccess(applyViewAs(owner, role)), role).toBe("not_found");
    expect(notebookAccess({ state: "unavailable" })).toBe("unavailable");
  });

  it("Given a book URL, Then the proxy knows the book and whether it is the preview route", () => {
    expect(notebookBookTarget(normalizeGatePath("/en/notebooks/java-core/"))).toEqual({ id: "java-core", isPreview: false });
    expect(notebookBookTarget(normalizeGatePath("/notebooks/spring/preview/"))).toEqual({ id: "spring", isPreview: true });
    expect(notebookBookTarget(normalizeGatePath("/notebooks/"))).toBeNull();
    expect(notebookBookTarget(normalizeGatePath("/notebooks/export/"))).toBeNull();
    expect(notebookBookTarget(normalizeGatePath("/notebooks/java-core/x/"))).toBeNull();
  });

  it("Given the API's entitlements, Then a book opens only when bought alone or in the combo; nothing when unknown", () => {
    expect(hasNotebook({ state: "ok", notebooks: ["spring"], all: false }, "spring")).toBe(true);
    expect(hasNotebook({ state: "ok", notebooks: ["spring"], all: false }, "java-core")).toBe(false);
    expect(hasNotebook({ state: "ok", notebooks: [], all: true }, "database")).toBe(true);
    expect(hasNotebook({ state: "none" }, "java-core")).toBe(false);
    expect(hasNotebook({ state: "unavailable" }, "java-core")).toBe(false);
  });
});

describe("notebook entitlement checker", () => {
  const reply = (status: number, body?: unknown) => async () => new Response(body === undefined ? null : JSON.stringify(body), { status });

  it("Given 200, Then the bought ids; 401/404 → none; 5xx or timeout → unavailable (not a guess)", async () => {
    const { createEntitlementChecker } = await import("./server/entitlements");
    expect(
      await createEntitlementChecker({
        origin: "http://api",
        fetch: reply(200, { notebooks: ["spring", 7], all: false }),
      })("s1"),
    ).toEqual({ state: "ok", notebooks: ["spring"], all: false });
    expect(
      await createEntitlementChecker({
        origin: "http://api",
        fetch: reply(401),
      })("s1"),
    ).toEqual({ state: "none" });
    expect(
      await createEntitlementChecker({
        origin: "http://api",
        fetch: reply(404),
      })("s1"),
    ).toEqual({ state: "none" });
    expect(
      await createEntitlementChecker({
        origin: "http://api",
        fetch: reply(503),
      })("s1"),
    ).toEqual({ state: "unavailable" });
    expect(
      await createEntitlementChecker({
        origin: "http://api",
        fetch: async () => Promise.reject(new Error("timeout")),
      })("s1"),
    ).toEqual({ state: "unavailable" });
    expect(
      await createEntitlementChecker({
        origin: "http://api",
        fetch: reply(200, {}),
      })(undefined),
    ).toEqual({ state: "none" });
  });

  it("Given a recent answer, Then it is reused for a few seconds; an outage is never cached", async () => {
    const { createEntitlementChecker } = await import("./server/entitlements");
    let calls = 0;
    let status = 503;
    const check = createEntitlementChecker({
      origin: "http://api",
      fetch: async () => (calls++, new Response(JSON.stringify({ notebooks: [], all: true }), { status })),
    });
    await check("s1");
    status = 200;
    await check("s1");
    await check("s1");
    expect(calls).toBe(2);
  });
});
