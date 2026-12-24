import { describe, expect, it } from "vitest";
import { excerpt, feedbackPath, hasFeedbackFilters, readFeedbackView, readReportParam } from "./feedback-admin";

describe("Góp ý & báo lỗi (admin): filters live in the URL", () => {
  it("Given no params, Then all statuses and kinds, 50 a page", () => {
    const view = readFeedbackView(new URLSearchParams());
    expect(view).toMatchObject({ query: "", status: "all", kind: "all", paging: { size: 50, page: 1 } });
    expect(feedbackPath(view)).toBe("/admin/bug-reports?page=0&size=50");
    expect(hasFeedbackFilters(view)).toBe(false);
  });

  it("Given status, kind, q and page, Then the API request carries them (page 0-based)", () => {
    const view = readFeedbackView(new URLSearchParams("status=NEW&kind=BUG&q=%20sql%20&page=2&size=25"));
    expect(feedbackPath(view)).toBe("/admin/bug-reports?page=1&size=25&q=sql&status=NEW&kind=BUG");
    expect(hasFeedbackFilters(view)).toBe(true);
  });

  it("Given the link in the mentor mail (?kind=MENTOR), Then only mentor requests are asked for", () => {
    expect(feedbackPath(readFeedbackView(new URLSearchParams("kind=MENTOR")))).toBe("/admin/bug-reports?page=0&size=50&kind=MENTOR");
  });

  it("Given unknown values, Then they fall back to all", () => {
    const view = readFeedbackView(new URLSearchParams("status=DONE&kind=IDEA"));
    expect(view.status).toBe("all");
    expect(view.kind).toBe("all");
  });

  it("?report= is a positive id or null", () => {
    expect(readReportParam(new URLSearchParams("report=42"))).toBe(42);
    expect(readReportParam(new URLSearchParams("report=-1"))).toBeNull();
    expect(readReportParam(new URLSearchParams("report=abc"))).toBeNull();
  });

  it("excerpt keeps one line", () => {
    expect(excerpt("a\n\nb   c")).toBe("a b c");
    expect(excerpt("x".repeat(200), 10)).toBe(`${"x".repeat(9)}…`);
  });
});
