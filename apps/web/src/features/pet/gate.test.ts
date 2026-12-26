import { describe, expect, it } from "vitest";
import { isGatedRequest } from "@/features/access/gate";
import { applyViewAs } from "@/features/access/view-as";
import { gardenAccess, isGardenPath, isPetHiddenRoute } from "./gate";

describe("garden gate", () => {
  it("Given garden URLs, Then only they match, and all of them need a session", () => {
    for (const path of ["/me/garden", "/me/garden/", "/me/garden/plants/"]) {
      expect(isGardenPath(path), path).toBe(true);
      expect(isGatedRequest(path), path).toBe(true);
    }
    for (const path of ["/me", "/me/gardening/", "/garden/"]) expect(isGardenPath(path), path).toBe(false);
  });

  it("Given it is not launched, Then only a session with the flag gets in and everyone else sees a 404", () => {
    const owner = { state: "valid", tier: "PRO", bypass: true, petGarden: true } as const;
    expect(gardenAccess(owner)).toBe("open");
    expect(gardenAccess({ state: "valid", tier: "PRO", bypass: true })).toBe("not_found");
    expect(gardenAccess({ state: "valid", tier: "MEMBER" })).toBe("not_found");
    expect(gardenAccess(null)).toBe("not_found");
    expect(gardenAccess({ state: "invalid" })).toBe("not_found");
    expect(gardenAccess({ state: "unavailable" })).toBe("unavailable");
    expect(gardenAccess(applyViewAs(owner, "member"))).toBe("not_found");
  });

  it("Given it is launched to members, Then a guest signs in first", () => {
    expect(gardenAccess(null, "members")).toBe("sign_in");
  });

  it("Then the pet never runs in admin, checkout, exams, mock interviews or duels", () => {
    for (const path of ["/admin/", "/admin/orders/", "/pro/", "/me/pro/", "/level-test/exam/", "/interview/mock/", "/interview/duel/ABC/", "/login/"]) expect(isPetHiddenRoute(path), path).toBe(true);
    for (const path of ["/", "/interview/", "/me/garden/", "/posts/a/"]) expect(isPetHiddenRoute(path), path).toBe(false);
  });
});
