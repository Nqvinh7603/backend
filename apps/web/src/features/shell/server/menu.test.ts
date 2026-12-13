import { describe, expect, it, vi } from "vitest";
import { fetchSiteMenu } from "./menu";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

const item = { key: "notebook", group: "main", labelVi: "Sổ tay", labelEn: "Notebooks", path: "/notebooks/", icon: "notebook-pen", audience: "ALL" };

describe("fetchSiteMenu (guest menu for the first HTML)", () => {
  it("Given the API answers, Then the launched items are in the server HTML (no item inserted after /api/menu)", async () => {
    const doFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [item] }), { status: 200 }));
    expect((await fetchSiteMenu(doFetch))?.map((entry) => entry.key)).toEqual(["notebook"]);
    expect(doFetch.mock.calls[0][0]).toMatch(/\/api\/menu$/);
  });

  it("Given the API fails or is unreachable, Then null (the sidebar uses the static menu)", async () => {
    expect(await fetchSiteMenu(vi.fn().mockResolvedValue(new Response("", { status: 503 })))).toBeNull();
    expect(await fetchSiteMenu(vi.fn().mockRejectedValue(new Error("down")))).toBeNull();
  });
});
