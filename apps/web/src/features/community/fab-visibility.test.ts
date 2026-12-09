import { describe, expect, it } from "vitest";
import { FAB_DISMISS_MS, isFabDismissed, isFabHiddenOn } from "./fab-visibility";

describe("isFabHiddenOn", () => {
  it("given a work surface, when the shell renders, then the floating Discord button is hidden", () => {
    for (const path of ["/admin", "/admin/", "/admin/people/", "/practice/two-sum/", "/practice/sql/joins-1/", "/project/url-shortener/", "/review-pr/n-plus-one/", "/incident-labs/checkout-pool-exhaustion/", "/interview/mock/", "/interview/quiz/", "/interview/java/what-is-jvm/", "/me/boards/42/"]) {
      expect(isFabHiddenOn(path), path).toBe(true);
    }
  });

  it("given a reading or listing page, when the shell renders, then the button shows", () => {
    for (const path of ["/", "/posts/", "/posts/jvm/", "/interview/", "/interview/java/", "/practice/sql/", "/project/", "/review-pr/", "/incident-labs/", "/me/", "/me/boards/", "/pro/", "/administrator"]) {
      expect(isFabHiddenOn(path), path).toBe(false);
    }
  });
});

describe("isFabDismissed", () => {
  const now = Date.UTC(2026, 11, 8);

  it("given nothing or junk stored, then it is not dismissed", () => {
    expect(isFabDismissed(null, now)).toBe(false);
    expect(isFabDismissed("", now)).toBe(false);
    expect(isFabDismissed("abc", now)).toBe(false);
  });

  it("given a dismissal less than 14 days ago, then it stays hidden; at 14 days it comes back", () => {
    expect(isFabDismissed(String(now - 1000), now)).toBe(true);
    expect(isFabDismissed(String(now - FAB_DISMISS_MS + 1), now)).toBe(true);
    expect(isFabDismissed(String(now - FAB_DISMISS_MS), now)).toBe(false);
  });

  it("given a timestamp in the future (clock changed), then it is not dismissed", () => {
    expect(isFabDismissed(String(now + 60_000), now)).toBe(false);
  });
});
