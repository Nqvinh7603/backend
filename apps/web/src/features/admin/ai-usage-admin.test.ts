import { describe, expect, it } from "vitest";
import { aiMembersPath, aiSessionsPath, answeredLabel, hasAiFilters, readAiUsageView, readSessionParam, tokensLabel, vnd } from "./ai-usage-admin";

const params = (query: string) => new URLSearchParams(query);

describe("AI usage admin view (filters in the URL)", () => {
  it("Given no query, Then the sessions view, every tier and status, cost sort, 50 rows a page", () => {
    const view = readAiUsageView(params(""));
    expect(view).toMatchObject({ view: "sessions", query: "", tier: "all", status: "all", sort: "cost", from: "", to: "" });
    expect(aiSessionsPath(view)).toBe("/admin/ai-interview/sessions?page=0&size=50");
    expect(aiMembersPath(view)).toBe("/admin/ai-interview/members?page=0&size=50");
    expect(hasAiFilters(view)).toBe(false);
  });

  it("Given filters, Then the API paths carry them and odd values fall back", () => {
    const view = readAiUsageView(params("view=members&q=%20an@x.vn%20&tier=PRO&status=DELETED&sort=recent&from=2026-12-01&to=2026-12-13&page=2&size=25"));
    expect(view.view).toBe("members");
    expect(aiSessionsPath(view)).toBe("/admin/ai-interview/sessions?page=1&size=25&q=an%40x.vn&tier=PRO&from=2026-12-01&to=2026-12-13&status=DELETED");
    expect(aiMembersPath(view)).toBe("/admin/ai-interview/members?page=1&size=25&q=an%40x.vn&tier=PRO&from=2026-12-01&to=2026-12-13&sort=recent");
    expect(hasAiFilters(view)).toBe(true);
    expect(readAiUsageView(params("tier=gold&status=x&sort=name&from=13/12")).tier).toBe("all");
    expect(readAiUsageView(params("from=13/12")).from).toBe("");
  });

  it("Given ?session=, Then a positive id or null", () => {
    expect(readSessionParam(params("session=42"))).toBe(42);
    expect(readSessionParam(params("session=-1"))).toBeNull();
    expect(readSessionParam(params("session=abc"))).toBeNull();
    expect(readSessionParam(params(""))).toBeNull();
  });
});

describe("AI usage formatting", () => {
  it("Given a cost in USD, Then about-VND rounded to 10 and a floor for tiny amounts", () => {
    expect(vnd(0.0382, "vi")).toBe("990 ₫");
    expect(vnd(0, "vi")).toBe("0 ₫");
    expect(vnd(0.0001, "vi")).toBe("<10 ₫");
    expect(vnd(10, "en")).toBe("260,000 ₫");
  });

  it("Given a deleted session, Then only the graded count (no total)", () => {
    expect(answeredLabel({ answered: 1, questions: 2 })).toBe("1/2");
    expect(answeredLabel({ answered: 1, questions: null })).toBe("1");
  });

  it("Given a call, Then input / output tokens and cache only when used", () => {
    expect(tokensLabel({ inputTokens: 2000, outputTokens: 1500, cacheReadTokens: 0, cacheWriteTokens: 0 }, "en")).toBe("in 2,000 · out 1,500");
    expect(tokensLabel({ inputTokens: 2000, outputTokens: 1500, cacheReadTokens: 1000, cacheWriteTokens: 0 }, "vi")).toBe("vào 2,000 · ra 1,500 · cache đọc 1,000");
  });
});
