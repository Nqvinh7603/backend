import { describe, expect, it } from "vitest";
import { campaignState, canSend, deferredCount, requestBody, withStatus, type NewsletterCampaign, type NewsletterPost, type NewsletterSummary } from "./newsletter";

const post = (slug: string, date: string, en = true): NewsletterPost => ({
  slug,
  date,
  coverPath: `/email/covers/java.jpg`,
  coverDarkPath: `/email/covers/java-dark.jpg`,
  copies: {
    vi: { title: `Bài ${slug}`, description: "Mô tả", path: `/posts/${slug}/` },
    ...(en ? { en: { title: `Post ${slug}`, description: "Description", path: `/en/posts/${slug}/` } } : {}),
  },
});
const summary = (subscribers: number, remainingToday = 400, announced: NewsletterSummary["announced"] = []): NewsletterSummary => ({ subscribers, dailyCap: 400, sentLast24h: 400 - remainingToday, remainingToday, announced });
const campaign = (queued: number, failed: number): NewsletterCampaign => ({ id: 1, slug: "a", title: "A", postUrl: "/", createdAt: "2026-11-24T00:00:00Z", recipients: 10, queued, sent: 10 - queued - failed, failed });

describe("withStatus", () => {
  it("Given posts and an announced slug, Then newest first and only that post is marked sent with its date", () => {
    const rows = withStatus([post("old", "2026-01-01"), post("new", "2026-11-20"), post("mid", "2026-06-01")], [{ slug: "mid", campaignId: 7, sentAt: "2026-06-02T08:00:00Z" }]);
    expect(rows.map((row) => row.slug)).toEqual(["new", "mid", "old"]);
    expect(rows.map((row) => row.status.kind)).toEqual(["unsent", "sent", "unsent"]);
    expect(rows[1].status).toEqual({ kind: "sent", sentAt: "2026-06-02T08:00:00Z", campaignId: 7 });
  });
  it("Given the summary has not loaded yet, Then every post is unsent", () => {
    expect(withStatus([post("a", "2026-01-01")]).every((row) => row.status.kind === "unsent")).toBe(true);
  });
});

describe("canSend", () => {
  const [unsent] = withStatus([post("a", "2026-01-01")]);
  const [sent] = withStatus([post("a", "2026-01-01")], [{ slug: "a", campaignId: 1, sentAt: "2026-01-02T00:00:00Z" }]);
  it("Given an unsent post and subscribers, Then it can be sent", () => {
    expect(canSend(unsent, summary(3))).toBe(true);
  });
  it("Given today's quota is used up, Then it can still be sent (mails wait for tomorrow)", () => {
    expect(canSend(unsent, summary(3, 0))).toBe(true);
  });
  it("Given no subscribers, an unloaded summary or an already sent post, Then it cannot", () => {
    expect(canSend(unsent, summary(0))).toBe(false);
    expect(canSend(unsent, undefined)).toBe(false);
    expect(canSend(sent, summary(3))).toBe(false);
  });
});

describe("deferredCount", () => {
  it("Given more subscribers than today's remaining quota, Then the difference waits", () => {
    expect(deferredCount(summary(450, 120))).toBe(330);
  });
  it("Given enough quota, Then nothing waits", () => {
    expect(deferredCount(summary(12, 400))).toBe(0);
  });
});

describe("requestBody", () => {
  it("Given a post with both languages, Then the API shape with relative paths and both copies", () => {
    expect(requestBody(post("kafka", "2026-01-01"))).toEqual({
      slug: "kafka",
      coverPath: "/email/covers/java.jpg",
      coverDarkPath: "/email/covers/java-dark.jpg",
      copies: { vi: { title: "Bài kafka", description: "Mô tả", path: "/posts/kafka/" }, en: { title: "Post kafka", description: "Description", path: "/en/posts/kafka/" } },
    });
  });
  it("Given a post without English, Then only the Vietnamese copy is sent", () => {
    expect(Object.keys(requestBody(post("vi-only", "2026-01-01", false)).copies)).toEqual(["vi"]);
  });
});

describe("campaignState", () => {
  it("Given mails still queued, Then sending; all done, Then done; any failure, Then partial", () => {
    expect(campaignState(campaign(4, 0))).toBe("sending");
    expect(campaignState(campaign(0, 0))).toBe("done");
    expect(campaignState(campaign(0, 2))).toBe("partial");
  });
});
