import { describe, expect, it } from "vitest";
import { createLaunchCheck } from "./server/launch";
import { isLevelTestPath, levelTestAccess, sharerFrom } from "./gate";

describe("level test launch flag", () => {
  it("Given the flag OFF, When a guest or a member without the flag opens /level-test, Then 404", () => {
    expect(levelTestAccess(null, false)).toBe("not_found");
    expect(levelTestAccess({ state: "valid", tier: "PRO" }, false)).toBe("not_found");
    expect(levelTestAccess({ state: "invalid" }, false)).toBe("not_found");
  });

  it("Given the flag OFF, When the owner (flag on the session) opens it, Then open; while viewing as a member, Then 404", () => {
    expect(levelTestAccess({ state: "valid", levelTest: true }, false)).toBe("open");
    expect(levelTestAccess({ state: "valid", levelTest: true, viewAs: "member" }, false)).toBe("not_found");
  });

  it("Given the flag ON (launched), When anyone opens it, Then open", () => {
    expect(levelTestAccess(null, true)).toBe("open");
    expect(levelTestAccess({ state: "valid" }, true)).toBe("open");
  });

  it("Given the API cannot answer, Then 503 rather than a guess", () => {
    expect(levelTestAccess(null, null)).toBe("unavailable");
    expect(levelTestAccess({ state: "unavailable" }, null)).toBe("unavailable");
  });

  it("Given paths, Then only /level-test and below belong to the feature", () => {
    expect(isLevelTestPath("/level-test")).toBe(true);
    expect(isLevelTestPath("/level-test/r/abc234xyz9kq/")).toBe(true);
    expect(isLevelTestPath("/level-tests")).toBe(false);
  });

  it("Given a shared link, Then the sharer is kept only for ?ref=leveltest with a valid id", () => {
    expect(sharerFrom("leveltest", "abc234xyz9kq")).toBe("abc234xyz9kq");
    expect(sharerFrom("LevelTest", " ABC234XYZ9KQ ")).toBe("abc234xyz9kq");
    expect(sharerFrom("threads", "abc234xyz9kq")).toBeNull();
    expect(sharerFrom("leveltest", "x;y")).toBeNull();
  });

  it("Given the public flag endpoint, Then it is cached a minute and errors are not cached", async () => {
    let calls = 0;
    let now = 0;
    let fail = true;
    const check = createLaunchCheck({
      origin: "http://api",
      now: () => now,
      fetch: (async () => {
        calls++;
        if (fail) throw new Error("down");
        return new Response(JSON.stringify({ enabled: true }), { status: 200 });
      }) as typeof fetch,
    });
    expect(await check()).toBeNull();
    fail = false;
    expect(await check()).toBe(true);
    expect(await check()).toBe(true);
    expect(calls).toBe(2);
    now = 61_000;
    await check();
    expect(calls).toBe(3);
  });
});
