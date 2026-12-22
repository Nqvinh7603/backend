import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { splitShortAnswer } from "./short-answer";

const CONTENT = path.join(__dirname, "../../../../../src/content/interview");

describe("splitShortAnswer", () => {
  it("given the usual short answer, when splitting, then lead, picture and points come apart", () => {
    const html = '<p><strong>Cache</strong> là…</p>\n<figure class="diagram"><svg><text>a</text></svg></figure>\n<p><strong>3 ý phải nói:</strong></p>\n<ol>\n<li>Một <code>x</code>.</li>\n<li>Hai.</li>\n<li>Ba.</li>\n</ol>';
    expect(splitShortAnswer(html)).toEqual({ lead: "<p><strong>Cache</strong> là…</p>", visual: '<figure class="diagram"><svg><text>a</text></svg></figure>', label: "3 ý phải nói", points: ["Một <code>x</code>.", "Hai.", "Ba."] });
  });

  it("given another shape, when splitting, then it returns null so the page keeps the whole block", () => {
    expect(splitShortAnswer("")).toBeNull();
    expect(splitShortAnswer("<p>Chỉ một đoạn.</p>")).toBeNull();
    expect(splitShortAnswer("<p>a</p><p><strong>Nhãn:</strong></p><ul><li>b</li></ul>")).toBeNull();
  });

  it("given every question file, when reading its short answer, then it follows that shape: one paragraph, one picture, a label, three points", () => {
    const files = fs.readdirSync(CONTENT, { recursive: true, encoding: "utf8" }).filter((file) => /^(vi|en)\/[^/]+\/[^_/][^/]*\.md$/.test(file));
    expect(files.length).toBeGreaterThan(100);
    const odd = files.filter((file) => {
      const short = fs.readFileSync(path.join(CONTENT, file), "utf8").split(/^## /m)[1]?.replace(/```[\s\S]*?```/g, "PICTURE") ?? "";
      const [, lead, picture, label, points, ...rest] = short.trim().split(/\n\s*\n/);
      return !(lead && /^(PICTURE$|\|)/.test(picture ?? "") && /^\*\*[^*]+\*\*$/.test(label ?? "") && (points?.match(/^\d\. /gm) ?? []).length === 3 && rest.length === 0);
    });
    expect(odd).toEqual([]);
  });
});
