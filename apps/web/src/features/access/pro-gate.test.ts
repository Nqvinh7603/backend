import { describe, expect, it } from "vitest";
import { classifyProRoute, isPrefetch, questionGate } from "./pro-gate";

describe("pro route classification", () => {
  it("given a question page, then question", () => {
    expect(classifyProRoute("/interview/jvm/gc-tuning")).toEqual({ kind: "question", topic: "jvm", slug: "gc-tuning" });
  });

  it("given a per-question answer JSON, then answer", () => {
    expect(classifyProRoute("/interview/answers/jvm/gc-tuning")).toEqual({ kind: "answer", topic: "jvm", slug: "gc-tuning" });
  });

  it("given the locked URL typed directly, then locked", () => {
    expect(classifyProRoute("/interview/jvm/gc-tuning/locked")).toEqual({ kind: "locked", topic: "jvm", slug: "gc-tuning" });
    expect(classifyProRoute("/interview/jvm/gc-tuning/preview")).toEqual({ kind: "preview", topic: "jvm", slug: "gc-tuning" });
  });

  it.each(["/interview/mock", "/interview/mock/locked"])("given %s, then mock", (url) => {
    expect(classifyProRoute(url)).toEqual({ kind: "mock" });
  });

  it.each(["/interview", "/interview/review", "/interview/java-core", "/interview/answers/java-core", "/posts/x/y", "/interview/review/x", "/interview/a/b/c"])("given %s, then not a pro route", (url) => {
    expect(classifyProRoute(url)).toBeNull();
  });
});

describe("prefetch detection", () => {
  const cases: Record<string, string>[] = [{ "next-router-prefetch": "1" }, { "next-router-segment-prefetch": "/_tree" }, { purpose: "prefetch" }, { "sec-purpose": "prefetch;prerender" }];
  it.each(cases)("given %j, then prefetch", (headers) => {
    expect(isPrefetch(new Headers(headers))).toBe(true);
  });

  it("given a navigation, then not prefetch", () => {
    expect(isPrefetch(new Headers({ rsc: "1" }))).toBe(false);
  });
});

describe("question gate (Max-only questions, 21/12/2026)", () => {
  const base = { isPro: false, bypass: false, viewAs: false, maxQuestions: false };

  it("given a Max member, then a max question opens through the API (view counted)", () => {
    expect(questionGate({ ...base, access: "max", isPro: true, maxQuestions: true })).toBe("ask");
  });

  it("given a Pro member who paid before the cutoff (API says maxQuestions), then a max question opens", () => {
    expect(questionGate({ ...base, access: "max", isPro: true, maxQuestions: true })).not.toBe("locked");
  });

  it("given a Pro member who paid on/after the cutoff or got Pro as a gift, then a max question is locked", () => {
    expect(questionGate({ ...base, access: "max", isPro: true })).toBe("locked");
  });

  it("given a free member, then a max question is locked and no trial is asked for", () => {
    expect(questionGate({ ...base, access: "max" })).toBe("locked");
  });

  it("given a free member, then a pro question still asks the API for a trial and pro_only stays locked", () => {
    expect(questionGate({ ...base, access: "pro" })).toBe("ask");
    expect(questionGate({ ...base, access: "pro_only" })).toBe("locked");
  });

  it("given staff, then everything opens; given view-as Pro, then max is locked and Pro questions open", () => {
    expect(questionGate({ ...base, access: "max", isPro: true, bypass: true })).toBe("open");
    expect(questionGate({ ...base, access: "max", isPro: true, viewAs: true })).toBe("locked");
    expect(questionGate({ ...base, access: "pro_only", isPro: true, viewAs: true })).toBe("open");
    expect(questionGate({ ...base, access: "max", isPro: true, viewAs: true, maxQuestions: true })).toBe("open");
  });

  it("given a free question, then it opens for everyone", () => {
    expect(questionGate({ ...base, access: "free" })).toBe("open");
  });
});
