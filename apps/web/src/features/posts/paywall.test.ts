import { describe, expect, it } from "vitest";
import { cutTeaser, stripPaywallMarker } from "./paywall";

const para = (word: string, n: number) => Array.from({ length: n }, (_, i) => `${word}${i}`).join(" ");
// Bài có mở bài rồi các mục h2 cùng độ dài: n mục, mỗi mục `per` chữ.
function post(intro: number, sections: number, per: number) {
  const parts = [para("intro", intro)];
  for (let i = 1; i <= sections; i++) parts.push(`## Mục ${i}`, "", para(`s${i}w`, per), "");
  return parts.join("\n\n");
}

describe("cutTeaser", () => {
  it("cuts a long pro post at the h2 closest to 40%, never before 30%", () => {
    const body = post(100, 10, 100); // 1100 words: sections start at 100, 200 … 1000 (+2 words per heading)
    const result = cutTeaser(body, "pro");
    expect(result.rule).toBe("section");
    expect(result.teaserWords / result.words).toBeGreaterThanOrEqual(0.3);
    expect(result.teaserWords / result.words).toBeLessThanOrEqual(0.45);
    expect(result.teaser).not.toContain("s4w0");
    expect(result.rest.startsWith("## Mục 4")).toBe(true);
    expect(result.outline.map((item) => item.text)).toEqual(["Mục 4", "Mục 5", "Mục 6", "Mục 7", "Mục 8", "Mục 9", "Mục 10"]);
  });

  it("uses a section boundary at or after 30% even when an earlier one is closer to 40%", () => {
    const body = [para("intro", 290), "## A", para("a", 400), "## B", para("b", 310)].join("\n\n");
    const result = cutTeaser(body, "pro");
    expect(result.teaserWords / result.words).toBeGreaterThanOrEqual(0.3);
    expect(result.rest.startsWith("## B") || result.rest.startsWith("## A")).toBe(true);
  });

  it("lets an explicit <!-- paywall --> marker override the automatic cut, and strips it", () => {
    const body = [para("intro", 50), "## A", para("a", 400), "<!-- paywall -->", para("hidden", 300), "## B", para("b", 300)].join("\n\n");
    const result = cutTeaser(body, "pro");
    expect(result.rule).toBe("marker");
    expect(result.teaser).toContain("a399");
    expect(result.teaser).not.toContain("hidden0");
    expect(result.rest).not.toContain("paywall");
    expect(result.outline).toEqual([{ depth: 2, text: "B" }]);
    expect(stripPaywallMarker(body)).not.toContain("paywall");
  });

  it("shows only the first section of a short post (under 600 words)", () => {
    const body = post(60, 5, 80); // 460 words
    const result = cutTeaser(body, "pro");
    expect(result.rule).toBe("first-section");
    expect(result.rest.startsWith("## Mục 1")).toBe(true);
    expect(result.teaserWords).toBe(60);
  });

  it("falls back to ~30% at a paragraph for a short post whose first section is too long", () => {
    const body = [para("p", 50), para("q", 50), para("r", 50), para("s", 50), "## Only", para("t", 100)].join("\n\n");
    const result = cutTeaser(body, "pro");
    expect(result.rule).toBe("paragraph");
    expect(result.teaserWords).toBe(100);
  });

  it("gives pro_only posts the intro only", () => {
    const body = post(120, 6, 200);
    const result = cutTeaser(body, "pro_only");
    expect(result.rule).toBe("intro");
    expect(result.teaserWords).toBe(120);
    expect(result.outline).toHaveLength(6);
  });

  it("gives pro_only posts with a tiny intro the first section", () => {
    const body = post(10, 6, 200);
    const result = cutTeaser(body, "pro_only");
    expect(result.rule).toBe("first-section");
    expect(result.rest.startsWith("## Mục 2")).toBe(true);
  });

  it("ignores headings inside code fences and ::: blocks", () => {
    const fenced = ["```md", "## not a heading", "```"].join("\n");
    const lab = [":::lab", "## also not", ":::"].join("\n");
    const body = [para("intro", 300), fenced, para("x", 100), lab, para("y", 100), "## Real", para("z", 500)].join("\n\n");
    const result = cutTeaser(body, "pro");
    expect(result.rest.startsWith("## Real")).toBe(true);
    expect(result.outline).toEqual([{ depth: 2, text: "Real" }]);
  });

  it("never cuts inside a fence when falling back to paragraphs", () => {
    const code = ["```java", "", para("code", 400), "", "```"].join("\n");
    const body = [para("intro", 100), code, para("after", 300)].join("\n\n");
    const result = cutTeaser(body, "pro");
    expect((result.teaser.match(/```/g) ?? []).length % 2).toBe(0);
  });
});
