import { describe, expect, it, vi } from "vitest";
import { fetchPublicPlans } from "./plans";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const plan = { code: "M12", name: "12 tháng", priceVnd: 199000, months: 12 };

describe("fetchPublicPlans", () => {
  it("Given the API answers, Then the plans come back for the server HTML", async () => {
    const doFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ plans: [plan] }), { status: 200 }));
    expect(await fetchPublicPlans("vi", doFetch)).toEqual([plan]);
    expect(doFetch.mock.calls[0][0]).toMatch(/\/api\/pro\/plans\?locale=vi$/);
  });

  it("Given the API fails or is down, Then null (the browser loads prices instead)", async () => {
    expect(await fetchPublicPlans("en", vi.fn().mockResolvedValue(new Response("", { status: 503 })))).toBeNull();
    expect(await fetchPublicPlans("en", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")))).toBeNull();
  });
});
