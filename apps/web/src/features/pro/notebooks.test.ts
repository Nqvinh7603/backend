import { describe, expect, it, vi } from "vitest";

const api = vi.fn();
vi.mock("@/features/api/client", () => ({ api: (...args: unknown[]) => api(...args) }));

const { createNotebookOrder, getNotebookEntitlements, ownsNotebook } = await import("./notebooks");

describe("notebook API client", () => {
  it("Given a member, When asking what they own, Then GET /notebooks/entitlements", async () => {
    api.mockResolvedValueOnce({ notebooks: ["spring"], all: false, comboPriceVnd: 140000 });
    expect(await getNotebookEntitlements()).toEqual({ notebooks: ["spring"], all: false, comboPriceVnd: 140000 });
    expect(api).toHaveBeenLastCalledWith("/notebooks/entitlements");
  });

  it("When ordering the combo, Then POST /notebooks/all/orders with the locale", async () => {
    api.mockResolvedValueOnce({ code: "SRABCDE" });
    await createNotebookOrder("all", "en");
    expect(api).toHaveBeenLastCalledWith("/notebooks/all/orders", { method: "POST", body: { locale: "en" } });
  });

  it("ownsNotebook: listed or all; nothing without entitlements", () => {
    expect(ownsNotebook({ notebooks: ["spring"], all: false }, "spring")).toBe(true);
    expect(ownsNotebook({ notebooks: ["spring"], all: false }, "database")).toBe(false);
    expect(ownsNotebook({ notebooks: [], all: true }, "database")).toBe(true);
    expect(ownsNotebook(null, "spring")).toBe(false);
  });
});
