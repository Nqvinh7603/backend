import { describe, expect, it } from "vitest";
import { isRealNavigation } from "./nav-progress-state";

describe("isRealNavigation", () => {
  const here = "https://steelreed.com/posts/?tag=java";

  it.each([
    ["another page", "/interview/"],
    ["same page, other query", "/posts/?tag=spring"],
    ["absolute same-origin URL", "https://steelreed.com/architecture/"],
  ])("given %s, then the progress bar runs", (_name, to) => {
    expect(isRealNavigation(here, to)).toBe(true);
  });

  it.each([
    ["hash jump on the same page", "/posts/?tag=java#top"],
    ["same URL", here],
    ["other origin", "https://github.com/"],
    ["garbage", "http://["],
  ])("given %s, then it does not", (_name, to) => {
    expect(isRealNavigation(here, to)).toBe(false);
  });
});
