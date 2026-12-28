import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HERO_SCENES } from "./hero";

describe("home hero", () => {
  it("given the four failures in the hero, when a guest picks one, then its question exists in both languages and is free to read", () => {
    const content = path.join(__dirname, "../../../../../src/content/interview");
    for (const { topic, slug } of HERO_SCENES) {
      for (const locale of ["vi", "en"]) {
        expect(fs.readFileSync(path.join(content, locale, topic, `${slug}.md`), "utf8"), `${locale}/${topic}/${slug}`).toMatch(/^access: free$/m);
      }
    }
  });
});
