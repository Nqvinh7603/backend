import { describe, expect, it } from "vitest";
import { resolveLegacyInterviewPath } from "@/features/interview/legacy-redirects";
import { targetHref } from "./comment-bans";

describe("link from a comment in admin to its page", () => {
  it("Given a comment on a question, Then the link reaches that question and that comment, in both languages", async () => {
    for (const [locale, prefix] of [["vi", ""], ["en", "/en"]] as const) {
      const [path, hash] = targetHref(locale, "question:kb-java-stack-vs-heap-memory", 2).split("#");
      expect(await resolveLegacyInterviewPath(path)).toBe(`${prefix}/interview/java-core/java-stack-vs-heap-memory/`);
      expect(hash).toBe("comment-2");
    }
  });

  it("Given a comment on a post, Then the link goes to that comment in the post", () => {
    expect(targetHref("vi", "post:hashmap", 7)).toBe("/posts/hashmap/#comment-7");
  });
});
