import matter from "gray-matter";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContributorCredit } from "./contributor-credit";
import { contentHref, parseContributor, submissionBody, validateSubmission, type SubmissionForm } from "./program";

const form = (change: Partial<SubmissionForm> = {}): SubmissionForm => ({
  type: "QUESTION",
  topic: "messaging-kafka",
  level: "mid",
  title: "Kafka giữ thứ tự message thế nào?",
  body: "## Trả lời ngắn\n\nTrong một partition.",
  context: "",
  creditName: "Duy N.",
  anonymous: false,
  acceptTerms: true,
  ...change,
});

describe("contributor credit from frontmatter", () => {
  it("Given `contributor: Duy N.` in frontmatter, When parsed, Then the name is kept", () => {
    const { data } = matter("---\ntitle: T?\ncontributor: '  Duy   N. '\n---\nbody");
    expect(parseContributor(data.contributor)).toBe("Duy N.");
  });

  it("Given no, empty, non-string or over-long contributor, Then there is no credit", () => {
    expect(parseContributor(undefined)).toBeUndefined();
    expect(parseContributor("   ")).toBeUndefined();
    expect(parseContributor(42)).toBeUndefined();
    expect(parseContributor("x".repeat(61))).toBeUndefined();
  });

  it("Given a name, When rendered in vi and en, Then it shows a small credit line linking to the program", () => {
    const vi = renderToStaticMarkup(<ContributorCredit locale="vi" name="Duy N." />);
    expect(vi).toContain("Đóng góp bởi");
    expect(vi).toContain("Duy N.");
    expect(vi).toMatch(/href="\/contribute\/?"/);
    const en = renderToStaticMarkup(<ContributorCredit locale="en" name="Duy N." />);
    expect(en).toContain("Contributed by");
    expect(en).toMatch(/href="\/en\/contribute\/?"/);
  });

  it("Given no name (anonymous), Then nothing is rendered", () => {
    expect(renderToStaticMarkup(<ContributorCredit locale="vi" />)).toBe("");
  });
});

describe("submission form validation", () => {
  it("Given a complete question with terms accepted, Then there is no error", () => {
    expect(validateSubmission(form())).toEqual([]);
  });

  it("Given terms not accepted, Then the terms error blocks sending", () => {
    expect(validateSubmission(form({ acceptTerms: false }))).toEqual(["terms"]);
  });

  it("Given an empty title, empty body or a question without topic, Then each is an error", () => {
    expect(validateSubmission(form({ title: "  ", body: "", topic: "" }))).toEqual(["title", "body", "topic"]);
  });

  it("Given a post, Then the topic is optional and the body may reach 20 000 characters, a question only 8 000", () => {
    expect(validateSubmission(form({ type: "POST", topic: "", body: "x".repeat(20000) }))).toEqual([]);
    expect(validateSubmission(form({ type: "POST", body: "x".repeat(20001) }))).toEqual(["body"]);
    expect(validateSubmission(form({ body: "x".repeat(8001) }))).toEqual(["body"]);
  });

  it("Given a credit name over 60 characters, Then it is an error unless anonymous", () => {
    expect(validateSubmission(form({ creditName: "x".repeat(61) }))).toEqual(["credit"]);
    expect(validateSubmission(form({ creditName: "x".repeat(61), anonymous: true }))).toEqual([]);
  });

  it("Given anonymous, When building the request, Then no credit name is sent; terms version always is", () => {
    expect(submissionBody(form({ anonymous: true, context: "  " }), "vi", "2026-12-07")).toMatchObject({ creditName: undefined, context: undefined, acceptTerms: true, termsVersion: "2026-12-07", locale: "vi" });
    expect(submissionBody(form(), "en", "v")).toMatchObject({ creditName: "Duy N.", topic: "messaging-kafka", type: "QUESTION" });
  });
});

describe("link to the published content", () => {
  it("Given an accepted question with a slug, Then it links to its interview page; a post to /posts", () => {
    expect(contentHref("vi", { type: "QUESTION", topic: "messaging-kafka", contentSlug: "kafka-order" })).toBe("/interview/messaging-kafka/kafka-order/");
    expect(contentHref("en", { type: "POST", contentSlug: "cache-aside" })).toBe("/en/posts/cache-aside/");
    expect(contentHref("vi", { type: "QUESTION", topic: "x" })).toBeUndefined();
  });
});
