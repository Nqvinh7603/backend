import { describe, expect, it } from "vitest";
import { nextIntent } from "./next-intent";

describe("nextIntent", () => {
  it.each([
    ["/interview/mock/", "mock"],
    ["/en/interview/ai/", "ai"],
    ["/interview/duel/", "duel"],
    ["/dau/abc123/", "duel"],
    ["/en/duel/abc123/", "duel"],
    ["/review-pr/", "reviewPr"],
    ["/review-pr/retry-storm/", "reviewPr"],
    ["/project/?tab=review-pr", "reviewPr"],
    ["/project/?tab=incident-labs", "incidentLabs"],
    ["/incident-labs/price-cache-oom/", "incidentLabs"],
    ["/aws-labs/s3-basics/", "awsLabs"],
    ["/book/java/", "book"],
    ["/me/plan/", "plan"],
    ["/jd/?k=java.sql&l=middle&on=2026-12-30&save=1", "jd"],
    ["/en/jd/", "jd"],
  ])("Given a guest heading to %s, Then the screen knows it is %s", (next, kind) => {
    expect(nextIntent(next)).toEqual({ kind });
  });

  it("Given a question or a post, Then its slug is kept so the server can name it", () => {
    expect(nextIntent("/interview/jvm/gc-basics/")).toEqual({ kind: "question", topic: "jvm", slug: "gc-basics" });
    expect(nextIntent("/en/posts/kafka-consumer-lag/?ref=threads")).toEqual({ kind: "post", slug: "kafka-consumer-lag" });
  });

  it("Given a checkout link with a plan, Then the plan code is read, and a voucher is only flagged", () => {
    expect(nextIntent("/me/pro/?plan=PRO_3M")).toEqual({ kind: "checkout", plan: "PRO_3M", hasVoucher: false });
    expect(nextIntent("/me/pro/?plan=PRO_3M&voucher=SECRET1")).toEqual({ kind: "checkout", plan: "PRO_3M", hasVoucher: true });
  });

  it.each([undefined, "/", "/roadmap/", "/me/", "/me/pro/", "/me/pro/?plan=<b>x</b>", "/project/", "/project/?tab=sql", "/interview/", "/interview/jvm/", "/interview/skim/x/", "/posts/", "/bookmarks/", "/me/planner/"])("Given an unknown target (%s), Then the general text stays", (next) => {
    expect(nextIntent(next)).toBeNull();
  });

  it.each(["//evil.com/interview/mock/", "https://evil.com/posts/x/", "/\\evil.com/book/", "/\t/evil.com/book/"])("Given an unsafe next (%s), Then nothing is read from it", (next) => {
    expect(nextIntent(next)).toBeNull();
  });
});
