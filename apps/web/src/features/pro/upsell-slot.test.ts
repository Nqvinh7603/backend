import { beforeEach, describe, expect, it, vi } from "vitest";
import { claimUpsell, resetUpsellMemory, upsellKey } from "./upsell-slot";

vi.mock("@/features/auth/current-user", () => ({ useCurrentUser: () => ({ user: null, isLoading: false }) }));
vi.mock("@/features/api/client", () => ({ api: vi.fn() }));

describe("upsell cap on the client", () => {
  beforeEach(() => resetUpsellMemory());

  it("Given the same member, day, surface and kind, Then the API is asked once per page", async () => {
    const ask = vi.fn().mockResolvedValue(true);
    expect(await claimUpsell(7, "offer_card", true, ask, "2026-12-09")).toBe(true);
    expect(await claimUpsell(7, "offer_card", true, ask, "2026-12-09")).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    // A new day or another surface asks again: the server decides which surface holds the day.
    await claimUpsell(7, "offer_card", true, ask, "2026-12-10");
    await claimUpsell(7, "review", true, ask, "2026-12-09");
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("Given the server says no to a proactive upsell, Then it stays hidden", async () => {
    const ask = vi.fn().mockResolvedValue(false);
    expect(await claimUpsell(8, "offer_card", true, ask, "2026-12-09")).toBe(false);
  });

  it("Given the network fails, Then a lock on opened Pro content still shows and a proactive upsell does not", async () => {
    const ask = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await claimUpsell(9, "question", false, ask, "2026-12-09")).toBe(true);
    expect(await claimUpsell(9, "offer_card", true, ask, "2026-12-09")).toBe(false);
  });

  it("keys separate member, day, surface and kind", () => {
    expect(upsellKey(1, "2026-12-09", "review", true)).toBe("1:2026-12-09:review:p");
    expect(upsellKey(1, "2026-12-09", "review", false)).toBe("1:2026-12-09:review:g");
  });
});
