import { describe, expect, it } from "vitest";
import { AI_INTERVIEW_PATH, companionActions, dayPart, isHiddenRoute, openTarget, pickDaily, readHidden, shouldAnimateEntrance, writeHidden } from "./companion";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), removeItem: (key: string) => void data.delete(key) };
}

const throwing = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("isHiddenRoute: Otto never covers checkout, admin, exams or the mock interview", () => {
  it.each(["/admin", "/admin/content/feedback/", "/pro/", "/me/pro/", "/level-test/exam/", "/level-test/q/12/", "/interview/mock/", "/interview/ai/", "/night-shift/", "/nam-2026/", "/share/nam-2026/1-abc/", "/login/"])("Given %s, Then hidden", (path) => {
    expect(isHiddenRoute(path)).toBe(true);
  });

  it.each(["/", "/posts/", "/interview/", "/interview/caching/x/", "/level-test/", "/me/", "/me/plan/", "/project/", "/prospects/", "/administrator-guide/"])("Given %s, Then shown", (path) => {
    expect(isHiddenRoute(path)).toBe(false);
  });
});

describe("Ẩn Otto: remembered per browser", () => {
  it("Given the viewer hid Otto, When reading the preference, Then hidden; showing it again clears the key", () => {
    const storage = memoryStorage();
    expect(readHidden(storage)).toBe(false);
    writeHidden(storage, true);
    expect(readHidden(storage)).toBe(true);
    writeHidden(storage, false);
    expect(readHidden(storage)).toBe(false);
  });

  it("Given storage is blocked or missing, Then shown and no throw", () => {
    expect(readHidden(throwing)).toBe(false);
    expect(() => writeHidden(throwing, true)).not.toThrow();
    expect(readHidden(undefined)).toBe(false);
  });

  it("Given a session, Then the entrance animation runs once", () => {
    const storage = memoryStorage();
    expect(shouldAnimateEntrance(storage)).toBe(true);
    expect(shouldAnimateEntrance(storage)).toBe(false);
    expect(shouldAnimateEntrance(throwing)).toBe(false);
  });
});

describe("greeting and daily tip", () => {
  it("Given the hour, Then the part of the day", () => {
    expect(dayPart(6)).toBe("morning");
    expect(dayPart(12)).toBe("noon");
    expect(dayPart(15)).toBe("afternoon");
    expect(dayPart(20)).toBe("evening");
    expect(dayPart(23)).toBe("night");
    expect(dayPart(2)).toBe("night");
  });

  it("Given the same day, Then the same tip; the next day, Then the next one", () => {
    const tips = ["a", "b", "c"];
    const morning = new Date(2026, 11, 12, 8);
    const night = new Date(2026, 11, 12, 22);
    const tomorrow = new Date(2026, 11, 13, 8);
    expect(pickDaily(tips, morning)).toBe(pickDaily(tips, night));
    expect(tips.indexOf(pickDaily(tips, tomorrow))).toBe((tips.indexOf(pickDaily(tips, morning)) + 1) % 3);
  });
});

describe("openTarget: clicking Otto opens the chat directly when Ask Otto is on", () => {
  it("Given Ask Otto is on, When clicked on a desktop, Then the chat panel (not the old menu)", () => {
    expect(openTarget(true, false)).toBe("chat");
  });

  it("Given Ask Otto is on, When clicked on a phone, Then the full-height chat sheet", () => {
    expect(openTarget(true, true)).toBe("sheet");
  });

  it("Given Ask Otto is off for the viewer, Then the old shortcut panel at any width", () => {
    expect(openTarget(false, false)).toBe("panel");
    expect(openTarget(false, true)).toBe("panel");
  });
});

describe("companionActions: shortcuts follow what is launched for the viewer", () => {
  it("Given the menu API lists level test and notebook, When a member opens the panel, Then level test, study plan, notebook", () => {
    const actions = companionActions("vi", { menuKeys: new Set(["today", "level-test", "notebook"]) }, true);
    expect(actions.map((action) => action.key)).toEqual(["levelTest", "plan", "notebook"]);
    expect(actions[1].href).toBe("/me/plan/");
  });

  it("Given a guest and nothing launched, Then only the roadmap (guests have no study plan)", () => {
    const actions = companionActions("en", { menuKeys: new Set(["today"]) }, false);
    expect(actions).toEqual([{ key: "plan", href: "/en/roadmap/" }]);
  });

  it("Given ai_interview is open for the viewer, Then the AI mock interview shows; otherwise never", () => {
    expect(companionActions("vi", { menuKeys: null, features: { aiInterview: true } }, true).map((action) => action.key)).toContain("aiInterview");
    expect(companionActions("vi", { menuKeys: null, features: { aiInterview: true } }, true).find((action) => action.key === "aiInterview")?.href).toBe(AI_INTERVIEW_PATH);
    expect(companionActions("vi", { menuKeys: new Set(["level-test", "notebook"]) }, true).map((action) => action.key)).not.toContain("aiInterview");
  });

  it("Given the menu API failed, Then the session flags decide; at most four shortcuts", () => {
    const actions = companionActions("vi", { menuKeys: null, features: { levelTest: true, notebook: true, aiInterview: true } }, true);
    expect(actions.map((action) => action.key)).toEqual(["levelTest", "plan", "aiInterview", "notebook"]);
    expect(companionActions("vi", { menuKeys: null, features: { levelTest: false } }, true).map((action) => action.key)).toEqual(["plan"]);
  });
});
