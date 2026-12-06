import { describe, expect, it } from "vitest";
import { LEGACY_ROADMAP_REDIRECTS } from "./redirects";

describe("roadmap redirects", () => {
  it("Given the old study path tab URLs, When redirected, Then both locales go permanently (308) to the Roadmap page", () => {
    expect(LEGACY_ROADMAP_REDIRECTS).toEqual([
      { source: "/interview/roadmap", destination: "/roadmap/", permanent: true },
      { source: "/interview/roadmap/", destination: "/roadmap/", permanent: true },
      { source: "/en/interview/roadmap", destination: "/en/roadmap/", permanent: true },
      { source: "/en/interview/roadmap/", destination: "/en/roadmap/", permanent: true },
    ]);
  });

  it("Given the Roadmap page itself, When redirects are read, Then /roadmap/ is not redirected anywhere (no loop)", () => {
    const sources = LEGACY_ROADMAP_REDIRECTS.map((rule) => rule.source);
    for (const path of ["/roadmap", "/roadmap/", "/en/roadmap", "/en/roadmap/"]) expect(sources).not.toContain(path);
  });
});
