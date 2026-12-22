import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TableOfContents } from "./table-of-contents";

describe("reading progress bar", () => {
  it("given a post with headings, when rendered, then the scroll-driven bar moves by transform, not width (Safari jank)", () => {
    const html = renderToStaticMarkup(<TableOfContents title="Mục lục" headings={[{ id: "a", text: "A", depth: 2 }, { id: "b", text: "B", depth: 2 }]} />);
    expect(html).toContain("scaleX(0)");
    expect(html).not.toMatch(/scaleX[^>]*transition|transition[^>]*scaleX/);
    expect(html).not.toMatch(/style="[^"]*width/);
  });
});
